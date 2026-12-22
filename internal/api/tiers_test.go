package api_test

import (
	"net/http"
	"slices"
	"testing"
)

func (c *testClient) createProfile(name string) string {
	c.t.Helper()
	resp, res := c.doJSON(http.MethodPost, "/api/profiles", map[string]any{"displayName": name})
	if resp.StatusCode != http.StatusCreated {
		c.t.Fatalf("create %s failed: %d %v", name, resp.StatusCode, res)
	}
	return res["profile"].(map[string]any)["id"].(string)
}

func (c *testClient) tier(letter string) []string {
	c.t.Helper()
	_, res := c.doJSON(http.MethodGet, "/api/tiers", nil)
	names := []string{}
	for _, item := range res["tiers"].(map[string]any)[letter].([]any) {
		names = append(names, item.(map[string]any)["displayName"].(string))
	}
	return names
}

func (c *testClient) unplaced() []string {
	c.t.Helper()
	_, res := c.doJSON(http.MethodGet, "/api/tiers", nil)
	names := []string{}
	for _, item := range res["unplaced"].([]any) {
		names = append(names, item.(map[string]any)["displayName"].(string))
	}
	slices.Sort(names)
	return names
}

func (c *testClient) place(profileID, tier string, position int) int {
	c.t.Helper()
	resp, _ := c.doJSON(http.MethodPut, "/api/tiers/"+profileID, map[string]any{"tier": tier, "position": position})
	return resp.StatusCode
}

func TestTierListIsSharedAndEditedPerCard(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("admin", "Admin", "admin", "AdminPass123!")
	env.createMemberDirect("m2", "Member Two", "member", "MemberPass123!")
	c1 := env.newClient()
	c1.login("admin", "AdminPass123!")
	c2 := env.newClient()
	c2.login("m2", "MemberPass123!")

	expect := func(who *testClient, letter string, want ...string) {
		t.Helper()
		if got := who.tier(letter); !slices.Equal(got, want) {
			t.Fatalf("tier %s = %v, want %v", letter, got, want)
		}
	}

	ana, ben, cy := c1.createProfile("Ana"), c1.createProfile("Ben"), c1.createProfile("Cy")

	// Two members edit from the same starting point. Both moves survive, and both see both.
	c1.place(ana, "S", 0)
	c2.place(ben, "S", 0)
	expect(c1, "S", "Ben", "Ana")
	expect(c2, "S", "Ben", "Ana")
	if got := c2.unplaced(); !slices.Equal(got, []string{"Cy"}) {
		t.Fatalf("unplaced = %v, want [Cy]", got)
	}

	// Reordering inside a tier, and a position past the end lands last.
	c2.place(ben, "S", 1)
	c1.place(cy, "S", 99)
	expect(c1, "S", "Ana", "Ben", "Cy")
	c1.place(cy, "S", 1)
	expect(c2, "S", "Ana", "Cy", "Ben")

	// Changing tier moves the card instead of copying it.
	c2.place(ana, "F", 0)
	expect(c1, "S", "Cy", "Ben")
	expect(c1, "F", "Ana")

	if resp, _ := c2.doJSON(http.MethodDelete, "/api/tiers/"+cy, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("remove from tier: %d", resp.StatusCode)
	}
	expect(c1, "S", "Ben")
	if got := c1.unplaced(); !slices.Equal(got, []string{"Cy"}) {
		t.Fatalf("unplaced = %v, want [Cy]", got)
	}

	if code := c1.place(ana, "Z", 0); code != http.StatusBadRequest {
		t.Fatalf("unknown tier returned %d, want 400", code)
	}
	if code := c1.place("prf_missing", "S", 0); code != http.StatusNotFound {
		t.Fatalf("unknown profile returned %d, want 404", code)
	}

	// Merging hands the source's placement to a target that has none.
	resp, res := c1.doJSON(http.MethodPost, "/api/admin/profiles/merge", map[string]any{
		"sourceProfileId": ana, "targetProfileId": cy, "resolutions": map[string]string{},
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("merge failed: %d %v", resp.StatusCode, res)
	}
	expect(c2, "F", "Cy")
}
