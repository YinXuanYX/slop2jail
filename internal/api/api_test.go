package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"io"
	"math"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/api"
	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/config"
	"github.com/YinXuanYX/slop2jail/internal/db"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/YinXuanYX/slop2jail/internal/sse"
	"github.com/YinXuanYX/slop2jail/internal/uploads"
)

type testEnv struct {
	t      *testing.T
	dir    string
	store  *db.Store
	server *httptest.Server
	srv    *api.Server
}

func newTestEnv(t *testing.T) *testEnv {
	t.Helper()
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "facet.db")
	upDir := filepath.Join(dir, "uploads")

	store, err := db.Open(dbPath)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	upStore, err := uploads.NewStore(upDir)
	if err != nil {
		t.Fatalf("open uploads: %v", err)
	}
	cfg := config.Config{
		Addr:          "127.0.0.1:0",
		DBPath:        dbPath,
		UploadsDir:    upDir,
		BackupDir:     filepath.Join(dir, "backups"),
		BaseURL:       "http://127.0.0.1:8080",
		CookieSecure:  false,
		SessionTTL:    24 * time.Hour,
		InviteTTL:     24 * time.Hour,
		MaxUploadSize: 5 * 1024 * 1024,
	}
	hub := sse.NewHub()
	srv := api.NewServer(cfg, store, upStore, hub)
	ts := httptest.NewServer(srv)

	t.Cleanup(func() {
		ts.Close()
		_ = store.Close()
	})
	return &testEnv{t: t, dir: dir, store: store, server: ts, srv: srv}
}

func (e *testEnv) createMemberDirect(username, display, role, password string) sqlcdb.Member {
	e.t.Helper()
	hash, err := auth.HashPassword(password)
	if err != nil {
		e.t.Fatalf("hash pw: %v", err)
	}
	now := auth.NowUTC()
	m, err := e.store.Queries.CreateMember(context.Background(), sqlcdb.CreateMemberParams{
		ID:           auth.NewID("mem"),
		Username:     username,
		DisplayName:  display,
		PasswordHash: hash,
		Role:         role,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err != nil {
		e.t.Fatalf("create member: %v", err)
	}
	return m
}

type testClient struct {
	t    *testing.T
	base string
	http *http.Client
	csrf string
}

func (e *testEnv) newClient() *testClient {
	jar, _ := cookiejar.New(nil)
	return &testClient{
		t:    e.t,
		base: e.server.URL,
		http: &http.Client{Jar: jar},
	}
}

func (c *testClient) doJSON(method, path string, body any) (*http.Response, map[string]any) {
	c.t.Helper()
	var rdr io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			c.t.Fatalf("marshal: %v", err)
		}
		rdr = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, c.base+path, rdr)
	if err != nil {
		c.t.Fatalf("new req: %v", err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.csrf != "" {
		req.Header.Set(auth.CSRFHeaderName, c.csrf)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		c.t.Fatalf("http %s %s: %v", method, path, err)
	}
	raw, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	if tok, ok := out["csrfToken"].(string); ok && tok != "" {
		c.csrf = tok
	}
	return resp, out
}

func (c *testClient) doRawJSON(method, path, rawJSON string) (*http.Response, map[string]any) {
	c.t.Helper()
	req, err := http.NewRequest(method, c.base+path, strings.NewReader(rawJSON))
	if err != nil {
		c.t.Fatalf("new req: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if c.csrf != "" {
		req.Header.Set(auth.CSRFHeaderName, c.csrf)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		c.t.Fatalf("http %s %s: %v", method, path, err)
	}
	raw, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return resp, out
}

func (c *testClient) login(username, password string) {
	c.t.Helper()
	resp, out := c.doJSON(http.MethodPost, "/api/auth/login", map[string]string{
		"username": username,
		"password": password,
	})
	if resp.StatusCode != http.StatusOK {
		c.t.Fatalf("login failed (%d): %v", resp.StatusCode, out)
	}
}

func TestAuthInvitesSessionsAndCSRF(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("admin", "Admin User", "admin", "AdminPass123!")

	admin := env.newClient()
	admin.login("admin", "AdminPass123!")

	// CSRF protection check: mutating request without CSRF token must be rejected
	savedCSRF := admin.csrf
	admin.csrf = ""
	resp, _ := admin.doJSON(http.MethodPost, "/api/profiles", map[string]string{"displayName": "Blocked"})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for missing CSRF, got %d", resp.StatusCode)
	}
	admin.csrf = savedCSRF

	// Create valid invitation
	resp, inv := admin.doJSON(http.MethodPost, "/api/admin/invitations", map[string]any{
		"note": "For Alice", "role": "member", "expiresHours": 24,
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create invite failed: %d %v", resp.StatusCode, inv)
	}
	token := inv["token"].(string)

	// Accept invitation as Alice
	alice := env.newClient()
	resp, acc := alice.doJSON(http.MethodPost, "/api/invites/"+token+"/accept", map[string]string{
		"username": "alice", "displayName": "Alice Wonder", "password": "AlicePassword1!",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("accept invite failed: %d %v", resp.StatusCode, acc)
	}
	aliceID := acc["member"].(map[string]any)["id"].(string)

	// Reusing the same invitation must fail
	bob := env.newClient()
	resp, _ = bob.doJSON(http.MethodPost, "/api/invites/"+token+"/accept", map[string]string{
		"username": "bob", "displayName": "Bob", "password": "BobPassword1!",
	})
	if resp.StatusCode != http.StatusGone && resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected reused invite rejection (410/409), got %d", resp.StatusCode)
	}

	// Revoked invitation must fail
	resp, inv2 := admin.doJSON(http.MethodPost, "/api/admin/invitations", map[string]any{"note": "Revoke me"})
	tok2 := inv2["token"].(string)
	inv2ID := inv2["id"].(string)
	resp, _ = admin.doJSON(http.MethodDelete, "/api/admin/invitations/"+inv2ID, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("revoke invite failed: %d", resp.StatusCode)
	}
	resp, _ = bob.doJSON(http.MethodPost, "/api/invites/"+tok2+"/accept", map[string]string{
		"username": "bob", "displayName": "Bob", "password": "BobPassword1!",
	})
	if resp.StatusCode != http.StatusGone {
		t.Fatalf("expected 410 for revoked invite, got %d", resp.StatusCode)
	}

	// Expired invitation must fail
	expTok, _ := auth.NewSecretToken()
	now := time.Now().UTC()
	_, err := env.store.Queries.CreateInvitation(context.Background(), sqlcdb.CreateInvitationParams{
		ID:        auth.NewID("inv"),
		TokenHash: auth.HashToken(expTok),
		Note:      "Expired",
		Role:      "member",
		CreatedBy: env.createMemberDirect("admin2", "A2", "admin", "AdminPass123!").ID,
		ExpiresAt: now.Add(-1 * time.Hour).Format(time.RFC3339Nano),
		CreatedAt: now.Add(-2 * time.Hour).Format(time.RFC3339Nano),
	})
	if err != nil {
		t.Fatalf("seed expired invite: %v", err)
	}
	resp, _ = bob.doJSON(http.MethodPost, "/api/invites/"+expTok+"/accept", map[string]string{
		"username": "bob", "displayName": "Bob", "password": "BobPassword1!",
	})
	if resp.StatusCode != http.StatusGone {
		t.Fatalf("expected 410 for expired invite, got %d", resp.StatusCode)
	}

	// Deactivating Alice must immediately invalidate her active session
	resp, _ = admin.doJSON(http.MethodPatch, "/api/admin/members/"+aliceID, map[string]any{"isActive": false})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("deactivate member failed: %d", resp.StatusCode)
	}
	resp, _ = alice.doJSON(http.MethodGet, "/api/profiles", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 after deactivation, got %d", resp.StatusCode)
	}
}

func TestRatingMathValidationSelfLinkAnonymityAndBlindMode(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("admin", "Aria Admin", "admin", "AdminPass123!")
	m2 := env.createMemberDirect("secretbob", "Bob Secret", "member", "MemberPass123!")

	c1 := env.newClient()
	c1.login("admin", "AdminPass123!")
	c2 := env.newClient()
	c2.login("secretbob", "MemberPass123!")

	// Create profile by name only
	resp, pRes := c1.doJSON(http.MethodPost, "/api/profiles", map[string]any{"displayName": "Jordan Vance"})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create profile failed: %d %v", resp.StatusCode, pRes)
	}
	pid := pRes["profile"].(map[string]any)["id"].(string)

	// Cross-account profile edit must be blocked
	resp, _ = c2.doJSON(http.MethodPatch, "/api/profiles/"+pid, map[string]any{"displayName": "Hacked"})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for cross-account profile edit, got %d", resp.StatusCode)
	}

	// Invalid scores: missing, fractional, out-of-range, string
	invalidPayloads := []string{
		`{"looks":50,"competence":50,"real":50,"humble":50}`,
		`{"looks":50.5,"competence":50,"real":50,"humble":50,"normality":50}`,
		`{"looks":-1,"competence":50,"real":50,"humble":50,"normality":50}`,
		`{"looks":101,"competence":50,"real":50,"humble":50,"normality":50}`,
		`{"looks":"50","competence":50,"real":50,"humble":50,"normality":50}`,
	}
	for _, payload := range invalidPayloads {
		resp, _ = c1.doRawJSON(http.MethodPut, "/api/profiles/"+pid+"/rating", payload)
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("expected 400 for invalid rating %s, got %d", payload, resp.StatusCode)
		}
	}

	// Exact GOAL.md math sequence:
	// 1) Member 1 rates Looks = 0 (deliberate zero!)
	resp, r1 := c1.doJSON(http.MethodPut, "/api/profiles/"+pid+"/rating", map[string]any{
		"looks": 0, "competence": 50, "real": 50, "humble": 50, "normality": 50,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("rating 0 failed: %d %v", resp.StatusCode, r1)
	}

	// 2) Member 2 rates Looks = 100 anonymously with an anonymous review
	resp, r2 := c2.doJSON(http.MethodPut, "/api/profiles/"+pid+"/rating", map[string]any{
		"looks": 100, "competence": 60, "real": 70, "humble": 80, "normality": 90,
		"isAnonymous": true,
		"review":      "Super sharp and reliable.",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("rating 100 failed: %d %v", resp.StatusCode, r2)
	}
	stats := r2["stats"].(map[string]any)
	if stats["ratingCount"].(float64) != 2 || math.Abs(stats["looks"].(float64)-50.0) > 1e-6 {
		t.Fatalf("expected looks=50 from 2 raters, got %v", stats)
	}

	// Verify Blind Mode hides group stats, reviews, and history
	resp, blindView := c1.doJSON(http.MethodGet, "/api/profiles/"+pid+"?blind=true", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("blind get failed: %d", resp.StatusCode)
	}
	if blindView["stats"] != nil || len(blindView["reviews"].([]any)) != 0 {
		t.Fatalf("blind mode leaked group data: %v", blindView)
	}

	// Verify Anonymous privacy: Member 1 viewing profile and home feed sees ZERO mention of secretbob/Bob Secret/m2.ID
	resp, normalView := c1.doJSON(http.MethodGet, "/api/profiles/"+pid, nil)
	rawProfile, _ := json.Marshal(normalView)
	for _, secret := range []string{m2.ID, "secretbob", "Bob Secret"} {
		if strings.Contains(string(rawProfile), secret) {
			t.Fatalf("anonymous author leaked %q in profile response: %s", secret, string(rawProfile))
		}
	}
	resp, homeView := c1.doJSON(http.MethodGet, "/api/home", nil)
	if len(homeView["recentActivity"].([]any)) == 0 {
		t.Fatalf("expected non-empty recentActivity in home feed")
	}
	rawHome, _ := json.Marshal(homeView)
	for _, secret := range []string{m2.ID, "secretbob", "Bob Secret"} {
		if strings.Contains(string(rawHome), secret) {
			t.Fatalf("anonymous author leaked %q in home response: %s", secret, string(rawHome))
		}
	}

	// 3) Member 2 edits Looks 100 -> 80 (also verify concurrent edit conflict first!)
	resp, _ = c2.doJSON(http.MethodPut, "/api/profiles/"+pid+"/rating", map[string]any{
		"looks": 80, "competence": 60, "real": 70, "humble": 80, "normality": 90,
		"expectedVersion": 999,
	})
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 on stale expectedVersion, got %d", resp.StatusCode)
	}
	resp, r2Edit := c2.doJSON(http.MethodPut, "/api/profiles/"+pid+"/rating", map[string]any{
		"looks": 80, "competence": 60, "real": 70, "humble": 80, "normality": 90,
		"expectedVersion": 1, "isAnonymous": true,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("edit rating failed: %d %v", resp.StatusCode, r2Edit)
	}
	stats = r2Edit["stats"].(map[string]any)
	if stats["ratingCount"].(float64) != 2 || math.Abs(stats["looks"].(float64)-40.0) > 1e-6 {
		t.Fatalf("expected looks=40 from 2 raters, got %v", stats)
	}

	// Distinct rated achievement count must remain 1 after editing!
	resp, ach := c2.doJSON(http.MethodGet, "/api/achievements", nil)
	for _, item := range ach["memberAchievements"].([]any) {
		m := item.(map[string]any)
		if m["key"] == "rated_1" && m["progress"].(float64) != 1 {
			t.Fatalf("editing rating incremented distinct count! got %v", m["progress"])
		}
	}

	// 4) Member 1 deletes rating (0) -> Looks mean becomes 80 from 1 rater!
	resp, _ = c1.doJSON(http.MethodDelete, "/api/profiles/"+pid+"/rating", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("delete rating failed: %d", resp.StatusCode)
	}
	resp, afterDel := c1.doJSON(http.MethodGet, "/api/profiles/"+pid, nil)
	stats = afterDel["stats"].(map[string]any)
	if stats["ratingCount"].(float64) != 1 || math.Abs(stats["looks"].(float64)-80.0) > 1e-6 {
		t.Fatalf("expected looks=80 from 1 rater after delete, got %v", stats)
	}

	// Linked self-rating block test: admin links profile to m2 -> existing self-rating removed & new self-rating blocked
	resp, linkRes := c1.doJSON(http.MethodPut, "/api/admin/profiles/"+pid+"/link", map[string]any{"memberId": m2.ID})
	if resp.StatusCode != http.StatusOK || linkRes["removedSelfRating"] != true {
		t.Fatalf("link profile expected removedSelfRating=true, got %d %v", resp.StatusCode, linkRes)
	}
	resp, _ = c2.doJSON(http.MethodPut, "/api/profiles/"+pid+"/rating", map[string]any{
		"looks": 90, "competence": 90, "real": 90, "humble": 90, "normality": 90,
	})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for linked self-rating, got %d", resp.StatusCode)
	}
}

func TestUploadsModerationMergeTiesTiersAndBackup(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("admin", "Admin", "admin", "AdminPass123!")
	env.createMemberDirect("u2", "User Two", "member", "MemberPass123!")
	m3 := env.createMemberDirect("u3", "User Three", "member", "MemberPass123!")

	c1 := env.newClient()
	c1.login("admin", "AdminPass123!")
	c2 := env.newClient()
	c2.login("u2", "MemberPass123!")
	c3 := env.newClient()
	c3.login("u3", "MemberPass123!")

	// Create 2 duplicate profiles + 1 tied profile
	_, pA := c1.doJSON(http.MethodPost, "/api/profiles", map[string]any{"displayName": "Alex Prime"})
	_, pB := c1.doJSON(http.MethodPost, "/api/profiles", map[string]any{"displayName": "Alex Duplicate"})
	_, pC := c1.doJSON(http.MethodPost, "/api/profiles", map[string]any{"displayName": "Casey Tie"})
	idA := pA["profile"].(map[string]any)["id"].(string)
	idB := pB["profile"].(map[string]any)["id"].(string)
	idC := pC["profile"].(map[string]any)["id"].(string)

	// Upload avatar validation + auth check
	var pngBuf bytes.Buffer
	img := image.NewRGBA(image.Rect(0, 0, 16, 16))
	img.Set(0, 0, color.RGBA{R: 209, G: 255, B: 101, A: 255})
	_ = png.Encode(&pngBuf, img)

	uploadAvatar := func(client *testClient, pid string, confirm bool, data []byte) *http.Response {
		var body bytes.Buffer
		mw := multipart.NewWriter(&body)
		if confirm {
			_ = mw.WriteField("permissionConfirmed", "true")
		}
		fw, _ := mw.CreateFormFile("file", "pic.png")
		_, _ = fw.Write(data)
		_ = mw.Close()
		req, _ := http.NewRequest(http.MethodPost, client.base+"/api/profiles/"+pid+"/avatar", &body)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set(auth.CSRFHeaderName, client.csrf)
		resp, err := client.http.Do(req)
		if err != nil {
			t.Fatalf("upload avatar: %v", err)
		}
		_ = resp.Body.Close()
		return resp
	}

	if resp := uploadAvatar(c1, idA, false, pngBuf.Bytes()); resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 when permissionConfirmed missing, got %d", resp.StatusCode)
	}
	if resp := uploadAvatar(c1, idA, true, []byte("not-an-image")); resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for non-image upload, got %d", resp.StatusCode)
	}
	if resp := uploadAvatar(c1, idA, true, pngBuf.Bytes()); resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for valid avatar upload, got %d", resp.StatusCode)
	}

	// Unauthenticated image access must be 401
	unauth := env.newClient()
	resp, _ := unauth.doJSON(http.MethodGet, "/api/profiles/"+idA+"/avatar", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated avatar access, got %d", resp.StatusCode)
	}
	// Authenticated image access must be 200
	req, _ := http.NewRequest(http.MethodGet, c2.base+"/api/profiles/"+idA+"/avatar", nil)
	avResp, _ := c2.http.Do(req)
	_ = avResp.Body.Close()
	if avResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for authenticated avatar access, got %d", avResp.StatusCode)
	}

	// Leaderboard gated overall check + tied scores check
	_, _ = c1.doJSON(http.MethodPut, "/api/profiles/"+idA+"/rating", map[string]any{"looks": 85, "competence": 80, "real": 80, "humble": 80, "normality": 50})
	_, _ = c1.doJSON(http.MethodPut, "/api/profiles/"+idC+"/rating", map[string]any{"looks": 85, "competence": 70, "real": 70, "humble": 70, "normality": 50})

	resp, overallLB := c1.doJSON(http.MethodGet, "/api/leaderboard?attribute=overall", nil)
	if resp.StatusCode != http.StatusOK || overallLB["gated"] != true {
		t.Fatalf("expected gated overall leaderboard, got %d %v", resp.StatusCode, overallLB)
	}
	resp, looksLB := c1.doJSON(http.MethodGet, "/api/leaderboard?attribute=looks", nil)
	entries := looksLB["entries"].([]any)
	if len(entries) != 2 || entries[0].(map[string]any)["rank"].(float64) != 1 || entries[1].(map[string]any)["rank"].(float64) != 1 || entries[0].(map[string]any)["tied"] != true {
		t.Fatalf("expected two tied rank-1 entries, got %v", entries)
	}

	// Personal tier list privacy
	resp, _ = c1.doJSON(http.MethodPut, "/api/tiers", map[string]any{
		"placements": []map[string]any{{"profileId": idA, "tier": "S", "position": 0}},
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("save tiers failed: %d", resp.StatusCode)
	}
	_, u2Tiers := c2.doJSON(http.MethodGet, "/api/tiers", nil)
	if len(u2Tiers["tiers"].(map[string]any)["S"].([]any)) != 0 {
		t.Fatalf("tier list leaked across members: %v", u2Tiers)
	}

	// Random draw exhaustion test
	resp, draw := c1.doJSON(http.MethodGet, "/api/random?exclude="+idA+","+idB+","+idC, nil)
	if resp.StatusCode != http.StatusOK || draw["exhausted"] != true {
		t.Fatalf("expected exhausted random pool, got %d %v", resp.StatusCode, draw)
	}

	// Conflicting Merge + Self-Rating Recheck:
	// c1 rated both idA (looks=85) and idB (looks=95).
	// c2 rated only idB (looks=75).
	// idA is linked to m3, and m3 had rated idB (looks=60) -> merge must drop m3's self-rating!
	_, _ = c1.doJSON(http.MethodPut, "/api/profiles/"+idB+"/rating", map[string]any{"looks": 95, "competence": 90, "real": 90, "humble": 90, "normality": 60})
	_, _ = c2.doJSON(http.MethodPut, "/api/profiles/"+idB+"/rating", map[string]any{"looks": 75, "competence": 70, "real": 70, "humble": 70, "normality": 60})
	_, _ = c3.doJSON(http.MethodPut, "/api/profiles/"+idB+"/rating", map[string]any{"looks": 60, "competence": 60, "real": 60, "humble": 60, "normality": 60})
	_, _ = c1.doJSON(http.MethodPut, "/api/admin/profiles/"+idA+"/link", map[string]any{"memberId": m3.ID})

	resp, prev := c1.doJSON(http.MethodPost, "/api/admin/profiles/merge/preview", map[string]string{
		"sourceProfileId": idB, "targetProfileId": idA,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("merge preview failed: %d %v", resp.StatusCode, prev)
	}
	conflicts := prev["conflicts"].([]any)
	if len(conflicts) != 1 || prev["selfRatingRemovedCount"].(float64) != 1 {
		t.Fatalf("expected 1 conflict & 1 self-rating removed in preview, got %v", prev)
	}
	conflictKey := conflicts[0].(map[string]any)["conflictKey"].(string)

	// Merge without explicit resolution must return 409
	resp, _ = c1.doJSON(http.MethodPost, "/api/admin/profiles/merge", map[string]any{
		"sourceProfileId": idB, "targetProfileId": idA, "resolutions": map[string]string{},
	})
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for unresolved merge conflict, got %d", resp.StatusCode)
	}

	// Merge keeping source (looks=95) + moving c2 (looks=75) -> mean looks = (95+75)/2 = 85, count = 2!
	resp, mergeRes := c1.doJSON(http.MethodPost, "/api/admin/profiles/merge", map[string]any{
		"sourceProfileId": idB,
		"targetProfileId": idA,
		"resolutions":     map[string]string{conflictKey: "keep_source"},
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("merge execute failed: %d %v", resp.StatusCode, mergeRes)
	}
	_, mergedProf := c1.doJSON(http.MethodGet, "/api/profiles/"+idA, nil)
	mStats := mergedProf["stats"].(map[string]any)
	if mStats["ratingCount"].(float64) != 2 || math.Abs(mStats["looks"].(float64)-85.0) > 1e-6 {
		t.Fatalf("expected merged stats count=2 looks=85, got %v", mStats)
	}

	// Comment moderation + report resolution
	_, cmtRes := c2.doJSON(http.MethodPost, "/api/profiles/"+idA+"/comments", map[string]any{"body": "Test comment"})
	cmtID := cmtRes["comment"].(map[string]any)["id"].(string)
	_, repRes := c1.doJSON(http.MethodPost, "/api/reports", map[string]any{
		"targetType": "comment", "targetId": cmtID, "profileId": idA, "reason": "Off-topic",
	})
	repID := repRes["report"].(map[string]any)["id"].(string)
	resp, _ = c1.doJSON(http.MethodPost, "/api/admin/comments/"+cmtID+"/moderate", map[string]any{"reason": "Cleaned"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("moderate comment failed: %d", resp.StatusCode)
	}
	resp, _ = c1.doJSON(http.MethodPatch, "/api/admin/reports/"+repID, map[string]any{"status": "resolved", "resolutionNote": "Moderated"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("resolve report failed: %d", resp.StatusCode)
	}

	// Consistent SQLite backup & restore verification into empty directory
	backupPath := filepath.Join(env.dir, "restored", "facet-backup.db")
	if err := env.store.VacuumBackup(context.Background(), backupPath); err != nil {
		t.Fatalf("vacuum backup failed: %v", err)
	}
	restored, err := db.Open(backupPath)
	if err != nil {
		t.Fatalf("open restored db: %v", err)
	}
	defer restored.Close()
	cnt, err := restored.Queries.CountActiveProfiles(context.Background())
	if err != nil || cnt != 2 {
		t.Fatalf("expected 2 active profiles in restored db, got %d (err=%v)", cnt, err)
	}
}
