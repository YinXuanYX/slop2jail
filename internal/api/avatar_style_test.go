package api_test

import (
	"bytes"
	"image"
	"image/png"
	"net/http"
	"strings"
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
	style := map[string]any{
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
	expectedSeed := originalSeed + "|player-v4|curly,brown,deep,oval,happy,button,smile,none,auto,none,none"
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
	style["effect"] = "hearts"
	style["positions"] = map[string]any{"eyes": map[string]int{"x": -3, "y": 2}}
	style["accessory"] = "rose"
	style["mouth"] = "lipstick"
	style["glasses"] = "cat-eye"
	style["background"] = "lavender"
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", style)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("repeat edit: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	if detail["profile"].(map[string]any)["avatarSeed"] != originalSeed+"|player-v4|shawl,brown,deep,oval,happy,button,lipstick,cat-eye,lavender,rose,hearts;eyes:-3:2" {
		t.Fatalf("repeat edit did not replace previous style: %v", detail)
	}

	for _, feature := range []string{"glasses", "background", "accessory", "effect", "positions"} {
		original := style[feature]
		style[feature] = "invalid"
		resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", style)
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("invalid %s: %d", feature, resp.StatusCode)
		}
		style[feature] = original
	}
	// Pixel portraits retain each independent selection and placement.
	pixel := map[string]any{
		"hair": "tudung", "hairColor": "espresso", "skin": "light", "face": "oval", "eyes": "wink",
		"nose": "button", "mouth": "grin", "brows": "arched", "iris": "amber", "cheeks": "freckles",
		"beard": "none", "outfit": "batik", "fabric": "sage", "earrings": "drops",
		"positions": map[string]any{"brows": map[string]int{"x": 1, "y": -2}},
	}
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", pixel)
	if resp.StatusCode != 200 {
		t.Fatalf("pixel style save: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	expectedPixel := originalSeed + "|player-v6|tudung,espresso,light,oval,wink,button,grin,none,auto,none,none,arched,amber,freckles,none,batik,sage,drops;brows:1:-2"
	if detail["profile"].(map[string]any)["avatarSeed"] != expectedPixel {
		t.Fatalf("pixel portrait mismatch: %v", detail)
	}
	pixel["face"], pixel["eyes"], pixel["lashes"] = "sweetheart", "doe", "wispy"
	pixel["positions"] = map[string]any{"eyes": map[string]int{"x": 1, "y": 0}, "lashes": map[string]int{"x": 0, "y": -1}}
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", pixel)
	if resp.StatusCode != 200 {
		t.Fatalf("lash save: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	expectedLashes := originalSeed + "|player-v7|tudung,espresso,light,sweetheart,doe,button,grin,none,auto,none,none,arched,amber,freckles,none,batik,sage,drops,wispy;eyes:1:0;lashes:0:-1"
	if detail["profile"].(map[string]any)["avatarSeed"] != expectedLashes {
		t.Fatalf("lash mismatch: %v", detail)
	}
	for _, key := range []string{"face", "eyes", "lashes", "brows", "iris", "cheeks", "beard", "outfit", "fabric", "earrings"} {
		old := pixel[key]
		pixel[key] = "invalid"
		resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", pixel)
		if resp.StatusCode != 400 {
			t.Fatalf("accepted invalid %s", key)
		}
		pixel[key] = old
	}
	pixel["hair"] = "butterfly"
	pixel["nose"] = "none"
	pixel["positions"] = map[string]any{"eyes": map[string]int{"x": 1, "y": 0, "size": 130}, "hair": map[string]int{"size": 95}}
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", pixel)
	if resp.StatusCode != 200 {
		t.Fatalf("size save: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	expectedScaled := originalSeed + "|player-v7|butterfly,espresso,light,sweetheart,doe,none,grin,none,auto,none,none,arched,amber,freckles,none,batik,sage,drops,wispy;hair:0:0:95;eyes:1:0:130"
	if detail["profile"].(map[string]any)["avatarSeed"] != expectedScaled {
		t.Fatalf("scaling mismatch: %v", detail)
	}
	for _, size := range []int{0, 49, 151} {
		pixel["positions"] = map[string]any{"eyes": map[string]int{"size": size}}
		resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", pixel)
		if resp.StatusCode != 400 {
			t.Fatalf("accepted invalid size %d", size)
		}
	}
	pixel["positions"] = map[string]any{}
	pixel["skin"], pixel["brows"], pixel["nose"], pixel["cheeks"] = "porcelain", "willow", "upturn", "dust"
	for _, accessory := range []string{"rose", "blue", "graphite", "oat", "buds", "wired", "cap", "beanie", "pack", "lanyard", "pencil", "pins", "mask", "bow"} {
		pixel["accessory"] = accessory
		resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", pixel)
		if resp.StatusCode != 200 {
			t.Fatalf("campus portrait %s: %d", accessory, resp.StatusCode)
		}
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	if !strings.Contains(detail["profile"].(map[string]any)["avatarSeed"].(string), ",porcelain,sweetheart,doe,upturn,grin,none,auto,bow,none,willow,amber,dust,") {
		t.Fatal("new choices missing on reload")
	}
	pixel["hair"], pixel["outfit"], pixel["mouth"], pixel["earrings"] = "waterfall", "blouse", "gloss", "daisy"
	resp, _ = editor.doJSON(http.MethodPut, path+"/avatar-style", pixel)
	if resp.StatusCode != 200 {
		t.Fatalf("new hairstyle and outfit: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	stored := detail["profile"].(map[string]any)["avatarSeed"].(string)
	if !strings.Contains(stored, "|waterfall,") || !strings.Contains(stored, ",gloss,") || !strings.Contains(stored, ",blouse,sage,daisy,") {
		t.Fatal("new styling options missing after save")
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 128, 128))); err != nil {
		t.Fatal(err)
	}
	payload := map[string]any{"png": buf.Bytes()}
	resp, _ = editor.doJSON("PUT", path+"/portrait", payload)
	if resp.StatusCode != 400 {
		t.Fatal("expected permission check")
	}
	payload["permissionConfirmed"] = true
	resp, _ = editor.doJSON("PUT", path+"/portrait", payload)
	if resp.StatusCode != 200 {
		t.Fatalf("portrait upload: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON("GET", path, nil)
	version, found := strings.CutPrefix(detail["profile"].(map[string]any)["avatarSeed"].(string), originalSeed+"|player-v5|")
	if !found {
		t.Fatal("portrait did not replace style")
	}
	url := "/api/portraits/" + version
	resp, _ = creator.doJSON("GET", url, nil)
	if resp.StatusCode != 200 || resp.Header.Get("Content-Type") != "image/png" {
		t.Fatal("missing saved PNG")
	}
	resp, _ = env.newClient().doJSON("GET", url, nil)
	if resp.StatusCode != 401 {
		t.Fatal("portrait visible without login")
	}
	resp, _ = editor.doJSON(http.MethodDelete, path+"/avatar-style", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reset avatar style: %d", resp.StatusCode)
	}
	_, detail = creator.doJSON(http.MethodGet, path, nil)
	if detail["profile"].(map[string]any)["avatarSeed"] != originalSeed || detail["profile"].(map[string]any)["hasAvatar"] != true {
		t.Fatalf("reset did not preserve original seed: %v", detail)
	}
	resp, _ = creator.doJSON("GET", url, nil)
	if resp.StatusCode != 404 {
		t.Fatal("portrait remained after reset")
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
