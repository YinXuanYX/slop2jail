package api

import (
	"database/sql"
	"fmt"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/YinXuanYX/slop2jail/internal/sse"
	"github.com/go-chi/chi/v5"
)

var usernameRe = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9_.-]{1,30}[a-zA-Z0-9]$`)
var hexColorRe = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func (s *Server) getAppSettingsMap(r *http.Request) map[string]string {
	rows, err := s.Store.Queries.ListSettings(r.Context())
	out := map[string]string{
		"app_title":              "FACET",
		"normality_description":  "Not yet defined by the group. Admins can customize this description in Settings.",
		"overall_formula_status": "undecided",
		"trend_window_days":      "14",
	}
	if err == nil {
		for _, row := range rows {
			out[row.Key] = row.Value
		}
	}
	return out
}

func (s *Server) trendWindowDays(r *http.Request) int {
	m := s.getAppSettingsMap(r)
	if n, err := strconv.Atoi(m["trend_window_days"]); err == nil && n >= 1 && n <= 365 {
		return n
	}
	return 14
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	settings := s.getAppSettingsMap(r)
	u, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeJSON(w, http.StatusOK, map[string]any{
			"authenticated": false,
			"settings":      settings,
		})
		return
	}

	prefs, err := s.Store.Queries.GetMemberPreferences(r.Context(), u.MemberID)
	if err != nil {
		prefs = sqlcdb.MemberPreference{
			MemberID:         u.MemberID,
			Theme:            "charcoal",
			CustomAccent:     "",
			MotionMode:       "full",
			DefaultBlindMode: 0,
		}
	}

	var linkedProfileID string
	_ = s.Store.DB.QueryRowContext(r.Context(), `SELECT id FROM profiles WHERE linked_member_id = ? AND deleted_at IS NULL`, u.MemberID).Scan(&linkedProfileID)

	writeJSON(w, http.StatusOK, map[string]any{
		"authenticated": true,
		"csrfToken":     u.CSRFToken,
		"member": map[string]any{
			"id":              u.MemberID,
			"username":        u.Username,
			"displayName":     u.DisplayName,
			"role":            u.Role,
			"linkedProfileId": linkedProfileID,
		},
		"preferences": map[string]any{
			"theme":            prefs.Theme,
			"customAccent":     prefs.CustomAccent,
			"motionMode":       prefs.MotionMode,
			"defaultBlindMode": prefs.DefaultBlindMode == 1,
		},
		"settings": settings,
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid login payload")
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	if req.Username == "" || req.Password == "" {
		writeError(w, http.StatusBadRequest, "username and password are required")
		return
	}

	ip := auth.ClientIP(r)
	if !s.LoginLim.Allow("ip:"+ip) || !s.LoginLim.Allow("user:"+strings.ToLower(req.Username)) {
		writeError(w, http.StatusTooManyRequests, "too many login attempts; please wait a few minutes")
		return
	}

	member, err := s.Store.Queries.GetMemberByUsername(r.Context(), req.Username)
	if err != nil || member.IsActive == 0 || !auth.VerifyPassword(req.Password, member.PasswordHash) {
		writeError(w, http.StatusUnauthorized, "invalid username or password")
		return
	}

	sessToken, csrfToken, err := s.createSessionForMember(r, member.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create session")
		return
	}

	secure := s.Cfg.CookieSecure || r.TLS != nil
	auth.SetSessionCookies(w, sessToken, csrfToken, int(s.Cfg.SessionTTL.Seconds()), secure)

	writeJSON(w, http.StatusOK, map[string]any{
		"authenticated": true,
		"csrfToken":     csrfToken,
		"member": map[string]any{
			"id":          member.ID,
			"username":    member.Username,
			"displayName": member.DisplayName,
			"role":        member.Role,
		},
	})
}

func (s *Server) createSessionForMember(r *http.Request, memberID string) (string, string, error) {
	sessToken, err := auth.NewSecretToken()
	if err != nil {
		return "", "", err
	}
	csrfToken, err := auth.NewSecretToken()
	if err != nil {
		return "", "", err
	}
	now := time.Now().UTC()
	ua := r.UserAgent()
	if len(ua) > 200 {
		ua = ua[:200]
	}
	_, err = s.Store.Queries.CreateSession(r.Context(), sqlcdb.CreateSessionParams{
		ID:         auth.NewID("ses"),
		MemberID:   memberID,
		TokenHash:  auth.HashToken(sessToken),
		CsrfToken:  csrfToken,
		UserAgent:  ua,
		ExpiresAt:  now.Add(s.Cfg.SessionTTL).Format(time.RFC3339Nano),
		CreatedAt:  now.Format(time.RFC3339Nano),
		LastSeenAt: now.Format(time.RFC3339Nano),
	})
	return sessToken, csrfToken, err
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if u, ok := auth.UserFromContext(r.Context()); ok {
		_ = s.Store.Queries.RevokeSession(r.Context(), sqlcdb.RevokeSessionParams{
			RevokedAt: sql.NullString{String: auth.NowUTC(), Valid: true},
			ID:        u.SessionID,
		})
	}
	secure := s.Cfg.CookieSecure || r.TLS != nil
	auth.ClearSessionCookies(w, secure)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleInspectInvite(w http.ResponseWriter, r *http.Request) {
	token := strings.TrimSpace(chi.URLParam(r, "token"))
	if token == "" {
		writeError(w, http.StatusBadRequest, "missing invitation token")
		return
	}
	inv, err := s.Store.Queries.GetInvitationByTokenHash(r.Context(), auth.HashToken(token))
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"valid": false, "status": "invalid"})
		return
	}
	now := auth.NowUTC()
	status := "valid"
	valid := true
	if inv.RevokedAt.Valid {
		status = "revoked"
		valid = false
	} else if inv.UsedAt.Valid {
		status = "used"
		valid = false
	} else if inv.ExpiresAt <= now {
		status = "expired"
		valid = false
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"valid":     valid,
		"status":    status,
		"role":      inv.Role,
		"expiresAt": inv.ExpiresAt,
	})
}

func (s *Server) handleAcceptInvite(w http.ResponseWriter, r *http.Request) {
	ip := auth.ClientIP(r)
	if !s.InviteLim.Allow("invite:" + ip) {
		writeError(w, http.StatusTooManyRequests, "too many invitation attempts; please wait")
		return
	}

	token := strings.TrimSpace(chi.URLParam(r, "token"))
	var req struct {
		Username    string `json:"username"`
		DisplayName string `json:"displayName"`
		Password    string `json:"password"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid registration payload")
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	req.DisplayName = strings.TrimSpace(req.DisplayName)
	if !usernameRe.MatchString(req.Username) {
		writeError(w, http.StatusBadRequest, "username must be 3-32 characters (letters, numbers, ., _, -)")
		return
	}
	if req.DisplayName == "" || len(req.DisplayName) > 60 {
		writeError(w, http.StatusBadRequest, "display name must be 1-60 characters")
		return
	}
	pwHash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	tx, err := s.Store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "transaction failed")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	inv, err := q.GetInvitationByTokenHash(r.Context(), auth.HashToken(token))
	if err != nil {
		writeError(w, http.StatusNotFound, "invitation link is invalid")
		return
	}
	now := auth.NowUTC()
	if inv.RevokedAt.Valid {
		writeError(w, http.StatusGone, "this invitation has been revoked")
		return
	}
	if inv.UsedAt.Valid {
		writeError(w, http.StatusGone, "this invitation has already been used")
		return
	}
	if inv.ExpiresAt <= now {
		writeError(w, http.StatusGone, "this invitation has expired")
		return
	}

	if _, err := q.GetMemberByUsername(r.Context(), req.Username); err == nil {
		writeError(w, http.StatusConflict, "username is already taken")
		return
	}

	memberID := auth.NewID("mem")
	member, err := q.CreateMember(r.Context(), sqlcdb.CreateMemberParams{
		ID:           memberID,
		Username:     req.Username,
		DisplayName:  req.DisplayName,
		PasswordHash: pwHash,
		Role:         inv.Role,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err != nil {
		writeError(w, http.StatusConflict, "could not create account; username may be taken")
		return
	}

	affected, err := q.MarkInvitationUsed(r.Context(), sqlcdb.MarkInvitationUsedParams{
		UsedAt:    sql.NullString{String: now, Valid: true},
		UsedBy:    sql.NullString{String: memberID, Valid: true},
		ID:        inv.ID,
		ExpiresAt: now,
	})
	if err != nil || affected != 1 {
		writeError(w, http.StatusConflict, "invitation is no longer valid")
		return
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to complete registration")
		return
	}

	sessToken, csrfToken, err := s.createSessionForMember(r, member.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "account created, but failed to start session")
		return
	}
	secure := s.Cfg.CookieSecure || r.TLS != nil
	auth.SetSessionCookies(w, sessToken, csrfToken, int(s.Cfg.SessionTTL.Seconds()), secure)

	writeJSON(w, http.StatusCreated, map[string]any{
		"authenticated": true,
		"csrfToken":     csrfToken,
		"member": map[string]any{
			"id":          member.ID,
			"username":    member.Username,
			"displayName": member.DisplayName,
			"role":        member.Role,
		},
	})
}

func (s *Server) handleUpdatePreferences(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		Theme            string `json:"theme"`
		CustomAccent     string `json:"customAccent"`
		MotionMode       string `json:"motionMode"`
		DefaultBlindMode bool   `json:"defaultBlindMode"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid preferences payload")
		return
	}
	switch req.Theme {
	case "charcoal", "slate", "graphite", "daylight":
	default:
		writeError(w, http.StatusBadRequest, "invalid theme")
		return
	}
	switch req.MotionMode {
	case "full", "balanced", "reduced":
	default:
		writeError(w, http.StatusBadRequest, "invalid motion mode")
		return
	}
	if req.CustomAccent != "" && !hexColorRe.MatchString(req.CustomAccent) {
		writeError(w, http.StatusBadRequest, "custom accent must be a 6-digit hex color like #D1FF65")
		return
	}
	blindInt := int64(0)
	if req.DefaultBlindMode {
		blindInt = 1
	}

	prefs, err := s.Store.Queries.UpsertMemberPreferences(r.Context(), sqlcdb.UpsertMemberPreferencesParams{
		MemberID:         u.MemberID,
		Theme:            req.Theme,
		CustomAccent:     req.CustomAccent,
		MotionMode:       req.MotionMode,
		DefaultBlindMode: blindInt,
		UpdatedAt:        auth.NowUTC(),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save preferences")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"theme":            prefs.Theme,
		"customAccent":     prefs.CustomAccent,
		"motionMode":       prefs.MotionMode,
		"defaultBlindMode": prefs.DefaultBlindMode == 1,
	})
}

func (s *Server) handleUpdateMe(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		DisplayName     *string `json:"displayName"`
		CurrentPassword string  `json:"currentPassword"`
		NewPassword     string  `json:"newPassword"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid account update payload")
		return
	}
	now := auth.NowUTC()
	if req.DisplayName != nil {
		name := strings.TrimSpace(*req.DisplayName)
		if name == "" || len(name) > 60 {
			writeError(w, http.StatusBadRequest, "display name must be 1-60 characters")
			return
		}
		if err := s.Store.Queries.UpdateMemberDisplayName(r.Context(), sqlcdb.UpdateMemberDisplayNameParams{
			DisplayName: name,
			UpdatedAt:   now,
			ID:          u.MemberID,
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to update display name")
			return
		}
	}
	if req.NewPassword != "" {
		member, err := s.Store.Queries.GetMemberByID(r.Context(), u.MemberID)
		if err != nil || !auth.VerifyPassword(req.CurrentPassword, member.PasswordHash) {
			writeError(w, http.StatusUnauthorized, "current password is incorrect")
			return
		}
		hash, err := auth.HashPassword(req.NewPassword)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		if err := s.Store.Queries.UpdateMemberPassword(r.Context(), sqlcdb.UpdateMemberPasswordParams{
			PasswordHash: hash,
			UpdatedAt:    now,
			ID:           u.MemberID,
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to update password")
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleSSE(w http.ResponseWriter, r *http.Request) {
	u, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "streaming unsupported")
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-store")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	ch, cancel := s.Hub.Subscribe(u.MemberID)
	defer cancel()

	// Initial hello event
	_, _ = w.Write([]byte("event: connected\ndata: {\"ok\":true}\n\n"))
	flusher.Flush()

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case <-ticker.C:
			_, _ = w.Write([]byte(": ping\n\n"))
			flusher.Flush()
		case ev, open := <-ch:
			if !open {
				return
			}
			b, err := sse.FormatSSE(ev)
			if err != nil {
				continue
			}
			_, _ = w.Write(b)
			flusher.Flush()
		}
	}
}

// --- Admin Auth & Member Management ---

func (s *Server) handleListInvitations(w http.ResponseWriter, r *http.Request) {
	rows, err := s.Store.Queries.ListInvitations(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list invitations")
		return
	}
	now := auth.NowUTC()
	out := make([]map[string]any, 0, len(rows))
	for _, inv := range rows {
		status := "active"
		if inv.RevokedAt.Valid {
			status = "revoked"
		} else if inv.UsedAt.Valid {
			status = "used"
		} else if inv.ExpiresAt <= now {
			status = "expired"
		}
		out = append(out, map[string]any{
			"id":          inv.ID,
			"note":        inv.Note,
			"role":        inv.Role,
			"status":      status,
			"creatorName": inv.CreatorName,
			"usedByName":  inv.UsedByName,
			"expiresAt":   inv.ExpiresAt,
			"usedAt":      inv.UsedAt.String,
			"revokedAt":   inv.RevokedAt.String,
			"createdAt":   inv.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"invitations": out})
}

func (s *Server) handleCreateInvitation(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		Note         string `json:"note"`
		Role         string `json:"role"`
		ExpiresHours int    `json:"expiresHours"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid invitation payload")
		return
	}
	if req.Role == "" {
		req.Role = "member"
	}
	if req.Role != "member" && req.Role != "admin" {
		writeError(w, http.StatusBadRequest, "role must be member or admin")
		return
	}
	ttl := s.Cfg.InviteTTL
	if req.ExpiresHours > 0 && req.ExpiresHours <= 720 {
		ttl = time.Duration(req.ExpiresHours) * time.Hour
	}

	rawToken, err := auth.NewSecretToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to generate invitation token")
		return
	}
	now := time.Now().UTC()
	inv, err := s.Store.Queries.CreateInvitation(r.Context(), sqlcdb.CreateInvitationParams{
		ID:        auth.NewID("inv"),
		TokenHash: auth.HashToken(rawToken),
		Note:      strings.TrimSpace(req.Note),
		Role:      req.Role,
		CreatedBy: u.MemberID,
		ExpiresAt: now.Add(ttl).Format(time.RFC3339Nano),
		CreatedAt: now.Format(time.RFC3339Nano),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save invitation")
		return
	}

	baseURL := s.Cfg.BaseURL
	if r.Host != "" {
		scheme := "http"
		if r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https" {
			scheme = "https"
		}
		baseURL = fmt.Sprintf("%s://%s", scheme, r.Host)
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"id":        inv.ID,
		"token":     rawToken,
		"inviteUrl": baseURL + "/invite/" + rawToken,
		"role":      inv.Role,
		"note":      inv.Note,
		"expiresAt": inv.ExpiresAt,
		"createdAt": inv.CreatedAt,
	})
}

func (s *Server) handleRevokeInvitation(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := s.Store.Queries.RevokeInvitation(r.Context(), sqlcdb.RevokeInvitationParams{
		RevokedAt: sql.NullString{String: auth.NowUTC(), Valid: true},
		ID:        id,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to revoke invitation")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleListMembers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.Store.Queries.ListMembers(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list members")
		return
	}
	out := make([]map[string]any, 0, len(rows))
	for _, m := range rows {
		out = append(out, map[string]any{
			"id":                m.ID,
			"username":          m.Username,
			"displayName":       m.DisplayName,
			"role":              m.Role,
			"isActive":          m.IsActive == 1,
			"linkedProfileId":   m.LinkedProfileID,
			"linkedProfileName": m.LinkedProfileName,
			"createdAt":         m.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"members": out})
}

func (s *Server) handleUpdateMember(w http.ResponseWriter, r *http.Request) {
	actor, _ := auth.UserFromContext(r.Context())
	targetID := chi.URLParam(r, "id")
	var req struct {
		IsActive *bool   `json:"isActive"`
		Role     *string `json:"role"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid member update payload")
		return
	}

	target, err := s.Store.Queries.GetMemberByID(r.Context(), targetID)
	if err != nil {
		writeError(w, http.StatusNotFound, "member not found")
		return
	}
	now := auth.NowUTC()

	if req.IsActive != nil {
		if !*req.IsActive && targetID == actor.MemberID {
			writeError(w, http.StatusBadRequest, "you cannot deactivate your own admin account")
			return
		}
		activeInt := int64(0)
		if *req.IsActive {
			activeInt = 1
		}
		if err := s.Store.Queries.UpdateMemberStatus(r.Context(), sqlcdb.UpdateMemberStatusParams{
			IsActive:  activeInt,
			UpdatedAt: now,
			ID:        targetID,
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to update member status")
			return
		}
		if !*req.IsActive {
			_ = s.Store.Queries.RevokeMemberSessions(r.Context(), sqlcdb.RevokeMemberSessionsParams{
				RevokedAt: sql.NullString{String: now, Valid: true},
				MemberID:  targetID,
			})
			s.Hub.DisconnectMember(targetID)
		}
	}

	if req.Role != nil {
		if *req.Role != "admin" && *req.Role != "member" {
			writeError(w, http.StatusBadRequest, "role must be admin or member")
			return
		}
		if target.Role == "admin" && *req.Role == "member" && targetID == actor.MemberID {
			writeError(w, http.StatusBadRequest, "you cannot demote your own admin account")
			return
		}
		if err := s.Store.Queries.UpdateMemberRole(r.Context(), sqlcdb.UpdateMemberRoleParams{
			Role:      *req.Role,
			UpdatedAt: now,
			ID:        targetID,
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to update role")
			return
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleRevokeMemberSessions(w http.ResponseWriter, r *http.Request) {
	targetID := chi.URLParam(r, "id")
	if err := s.Store.Queries.RevokeMemberSessions(r.Context(), sqlcdb.RevokeMemberSessionsParams{
		RevokedAt: sql.NullString{String: auth.NowUTC(), Valid: true},
		MemberID:  targetID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to revoke sessions")
		return
	}
	s.Hub.DisconnectMember(targetID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleUpdateSettings(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AppTitle             *string `json:"appTitle"`
		NormalityDescription *string `json:"normalityDescription"`
		TrendWindowDays      *int    `json:"trendWindowDays"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid settings payload")
		return
	}
	now := auth.NowUTC()
	if req.AppTitle != nil {
		t := strings.TrimSpace(*req.AppTitle)
		if t == "" || len(t) > 40 {
			writeError(w, http.StatusBadRequest, "app title must be 1-40 characters")
			return
		}
		_ = s.Store.Queries.UpsertSetting(r.Context(), sqlcdb.UpsertSettingParams{Key: "app_title", Value: t, UpdatedAt: now})
	}
	if req.NormalityDescription != nil {
		d := strings.TrimSpace(*req.NormalityDescription)
		if len(d) > 300 {
			writeError(w, http.StatusBadRequest, "normality description max 300 characters")
			return
		}
		_ = s.Store.Queries.UpsertSetting(r.Context(), sqlcdb.UpsertSettingParams{Key: "normality_description", Value: d, UpdatedAt: now})
	}
	if req.TrendWindowDays != nil {
		if *req.TrendWindowDays < 1 || *req.TrendWindowDays > 365 {
			writeError(w, http.StatusBadRequest, "trend window must be 1-365 days")
			return
		}
		_ = s.Store.Queries.UpsertSetting(r.Context(), sqlcdb.UpsertSettingParams{Key: "trend_window_days", Value: strconv.Itoa(*req.TrendWindowDays), UpdatedAt: now})
	}
	s.Hub.Broadcast("settings_updated", "")
	writeJSON(w, http.StatusOK, map[string]any{"settings": s.getAppSettingsMap(r)})
}

func (s *Server) handleUpdateAchievement(w http.ResponseWriter, r *http.Request) {
	key := chi.URLParam(r, "key")
	var req struct {
		Title         string `json:"title"`
		Description   string `json:"description"`
		Threshold     int64  `json:"threshold"`
		MinSampleSize int64  `json:"minSampleSize"`
		Enabled       bool   `json:"enabled"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid achievement payload")
		return
	}
	if strings.TrimSpace(req.Title) == "" || req.Threshold < 1 || req.MinSampleSize < 0 {
		writeError(w, http.StatusBadRequest, "invalid achievement values")
		return
	}
	en := int64(0)
	if req.Enabled {
		en = 1
	}
	res, err := s.Store.DB.ExecContext(r.Context(), `
		UPDATE achievement_definitions
		SET title = ?, description = ?, threshold = ?, min_sample_size = ?, enabled = ?, updated_at = ?
		WHERE key = ? AND gated_by_formula = 0
	`, strings.TrimSpace(req.Title), strings.TrimSpace(req.Description), req.Threshold, req.MinSampleSize, en, auth.NowUTC(), key)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update achievement")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusBadRequest, "achievement not found or locked pending overall formula")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
