package api_test

import (
	"net/http"
	"testing"
)

func TestSharedAvatarStyles(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("admin", "Admin", "admin", "AdminPass123!")
	env.createMemberDirect("member", "Member", "member", "MemberPass123!")
	creator := env.newClient()
	creator.login("admin", "AdminPass123!")
	editor := env.newClient()
	editor.login("member", "MemberPass123!")

	resp, created := creator.doJSON(http.MethodPost, "/api/profiles", map[string]string{
		"displayName": "Player", "gender": "female",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create profile: %d %v", resp.StatusCode, created)
	}
	profile := created["profile"].(map[string]any)
	path := "/api/profiles/" + profile["id"].(string)
	originalSeed := profile["avatarSeed"].(string)
	if _, err := env.store.DB.Exec("UPDATE profiles SET avatar_path = ?, avatar_permission_confirmed = 1 WHERE id = ?", "existing.png", profile["id"]); err != nil {
		t.Fatalf("set existing photo: %v", err)
	}
	style := map[string]string{
		"hair": "curly", "hairColor": "brown", "skin": "deep", "face": "oval",
		"eyes": "happy", "nose": "button", "mouth": "smile",
	}

	// A signed-out visitor cannot edit a shared avatar.
	resp, _ = env.newClient().doJSON(http.MethodPut, path+"/avatar-style", style)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated avatar edit: %d", resp.StatusCode)
	}

	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", style)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("shared avatar edit: %d", resp.StatusCode)
	}
	expectedSeed := originalSeed + "|player-v3|curly,brown,deep,oval,happy,button,smile,none,auto,none"
	_, detail := creator.doJSON(http.MethodGet, path, nil)
	if detail["profile"].(map[string]any)["avatarSeed"] != expectedSeed || detail["profile"].(map[string]any)["hasAvatar"] != true {
		t.Fatalf("avatar edit not visible to creator: %v", detail)
	}
	_, collection := creator.doJSON(http.MethodGet, "/api/profiles?gender=female", nil)
	listed := collection["profiles"].([]any)
	if len(listed) != 1 || listed[0].(map[string]any)["avatarSeed"] != expectedSeed {
		t.Fatalf("avatar edit not visible in list: %v", collection)
	}

	style["hair"] = "invalid"
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", style)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid avatar style: %d", resp.StatusCode)
	}
	// A saved legacy style upgrades in place, preserving its original seed.
	if _, err := env.store.DB.Exec("UPDATE profiles SET avatar_seed = ? WHERE id = ?",
		originalSeed+"|player-v1|curly,brown,deep,oval,happy,button,smile", profile["id"]); err != nil {
		t.Fatalf("set legacy avatar: %v", err)
	}
	style["hair"] = "shawl"
	style["accessory"] = "rose"
	style["mouth"] = "lipstick"
	style["glasses"] = "cat-eye"
	style["background"] = "lavender"
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", style)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("repeat edit: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	if detail["profile"].(map[string]any)["avatarSeed"] != originalSeed+"|player-v3|shawl,brown,deep,oval,happy,button,lipstick,cat-eye,lavender,rose" {
		t.Fatalf("repeat edit did not replace previous style: %v", detail)
	}

	for _, feature := range []string{"glasses", "background", "accessory"} {
		original := style[feature]
		style[feature] = "invalid"
		resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", style)
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("invalid %s: %d", feature, resp.StatusCode)
		}
		style[feature] = original
	}
	resp, _ = editor.doJSON(http.MethodDelete, path+"/avatar-style", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reset avatar style: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	if detail["profile"].(map[string]any)["avatarSeed"] != originalSeed || detail["profile"].(map[string]any)["hasAvatar"] != true {
		t.Fatalf("reset did not preserve original seed: %v", detail)
	}
	resp, _ = creator.doJSON(http.MethodDelete, path, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("delete profile: %d", resp.StatusCode)
	}
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", style)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("deleted profile avatar edit: %d", resp.StatusCode)
	}
}
