package api_test

import (
	"net/http"
	"testing"
)

func TestGachaPoolsPullsPityHistoryAndCollection(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("admin", "Admin", "admin", "AdminPass123!")
	env.createMemberDirect("m2", "Member Two", "member", "MemberPass123!")

	c1 := env.newClient()
	c1.login("admin", "AdminPass123!")
	c2 := env.newClient()
	c2.login("m2", "MemberPass123!")

	makeRated := func(name string, l, c, r, h, n int) string {
		resp, res := c1.doJSON(http.MethodPost, "/api/profiles", map[string]any{"displayName": name})
		if resp.StatusCode != http.StatusCreated {
			t.Fatalf("create %s failed: %d", name, resp.StatusCode)
		}
		pid := res["profile"].(map[string]any)["id"].(string)
		resp, _ = c1.doJSON(http.MethodPut, "/api/profiles/"+pid+"/rating", map[string]any{
			"looks": l, "competence": c, "real": r, "humble": h, "normality": n,
		})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("rate %s failed: %d", name, resp.StatusCode)
		}
		return pid
	}

	makeRated("Sora Apex", 92, 90, 88, 86, 84)          // 88.0 -> 5*
	makeRated("Elena Prime", 84, 86, 82, 80, 83)        // 83.0 -> 5*
	toby := makeRated("Toby Chill", 70, 72, 74, 68, 66) // 70.0 -> 4*
	makeRated("Rohan Cozy", 62, 65, 68, 60, 55)         // 62.0 -> 3*
	makeRated("Milo Mid", 50, 52, 54, 48, 46)           // 50.0 -> 2*
	makeRated("Niko Low", 35, 38, 40, 32, 30)           // 35.0 -> 1*

	// A second rater gives Toby fractional averages: 70.5, 71.5, 74.5, 67.5, 66.5.
	resp, _ := c2.doJSON(http.MethodPut, "/api/profiles/"+toby+"/rating", map[string]any{
		"looks": 71, "competence": 71, "real": 75, "humble": 67, "normality": 67,
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("second rating failed: %d", resp.StatusCode)
	}

	resp, state := c1.doJSON(http.MethodGet, "/api/gacha/state", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("gacha state failed: %d %v", resp.StatusCode, state)
	}
	pools := state["pools"].(map[string]any)
	if len(pools["fiveStars"].([]any)) != 2 || len(pools["fourStars"].([]any)) != 1 || len(pools["threeStars"].([]any)) != 1 || len(pools["twoStars"].([]any)) != 1 || len(pools["oneStars"].([]any)) != 1 {
		t.Fatalf("expected 2/1/1/1/1 split across 5 rarities, got %v", pools)
	}
	if state["fallback5Star"] != false {
		t.Fatalf("expected fallback5Star=false")
	}

	resp, pull10 := c1.doJSON(http.MethodPost, "/api/gacha/pull", map[string]any{"banner": "featured", "count": 10})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("10-pull failed: %d %v", resp.StatusCode, pull10)
	}
	pulls := pull10["pulls"].([]any)
	if len(pulls) != 10 {
		t.Fatalf("expected 10 pulls, got %d", len(pulls))
	}
	highest := int(pull10["highestRarity"].(float64))
	if highest < 4 {
		t.Fatalf("miHoYo 10-pull guarantee violated: highestRarity=%d", highest)
	}
	for _, raw := range pulls {
		item := raw.(map[string]any)
		if item["itemKind"] == "profile" {
			prof := item["profile"].(map[string]any)
			if prof["overallScore"].(float64) <= 0 {
				t.Fatalf("expected positive overallScore on pulled profile card: %v", prof)
			}
		}
	}

	resp, hist1 := c1.doJSON(http.MethodGet, "/api/gacha/history?banner=featured", nil)
	if resp.StatusCode != http.StatusOK || int(hist1["total"].(float64)) != 10 {
		t.Fatalf("expected 10 history rows for c1, got %v", hist1)
	}
	resp, hist2 := c2.doJSON(http.MethodGet, "/api/gacha/history", nil)
	if resp.StatusCode != http.StatusOK || int(hist2["total"].(float64)) != 0 {
		t.Fatalf("expected 0 history rows for c2 (isolated per member), got %v", hist2)
	}

	resp, col := c1.doJSON(http.MethodGet, "/api/gacha/collection", nil)
	if resp.StatusCode != http.StatusOK || int(col["ownedCount"].(float64)) < 1 {
		t.Fatalf("expected >=1 owned profile in collection after 10-pull, got %v", col)
	}

	// Card stats must be the same numbers the profile page shows.
	for _, raw := range col["entries"].([]any) {
		card := raw.(map[string]any)["profile"].(map[string]any)
		resp, detail := c1.doJSON(http.MethodGet, "/api/profiles/"+card["id"].(string), nil)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("profile detail failed: %d", resp.StatusCode)
		}
		stats := detail["stats"].(map[string]any)
		for _, key := range []string{"looks", "competence", "real", "humble", "normality", "ratingCount"} {
			if card[key] != stats[key] {
				t.Fatalf("%s %s: card shows %v, profile shows %v", card["displayName"], key, card[key], stats[key])
			}
		}
	}

	resp, _ = c1.doJSON(http.MethodPost, "/api/gacha/pull", map[string]any{"banner": "featured", "count": 5})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid count=5, got %d", resp.StatusCode)
	}

	gotFive := highest == 5
	for i := 0; i < 8 && !gotFive; i++ {
		resp, batch := c1.doJSON(http.MethodPost, "/api/gacha/pull", map[string]any{"banner": "featured", "count": 10})
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("pull batch %d failed: %d", i, resp.StatusCode)
		}
		if int(batch["highestRarity"].(float64)) == 5 {
			gotFive = true
		}
	}
	if !gotFive {
		t.Fatalf("hard pity 90 failed to produce a 5* across 90 pulls!")
	}
}
