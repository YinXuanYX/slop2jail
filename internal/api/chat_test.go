package api_test

import (
	"bufio"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"
)

func (c *testClient) say(body string) (int, int64) {
	c.t.Helper()
	resp, res := c.doJSON(http.MethodPost, "/api/chat", map[string]any{"body": body})
	if resp.StatusCode != http.StatusCreated {
		return resp.StatusCode, 0
	}
	return resp.StatusCode, int64(res["message"].(map[string]any)["id"].(float64))
}

func (c *testClient) chat(query string) (messages []map[string]any, hasMore bool) {
	c.t.Helper()
	resp, res := c.doJSON(http.MethodGet, "/api/chat"+query, nil)
	if resp.StatusCode != http.StatusOK {
		c.t.Fatalf("list chat%s: %d %v", query, resp.StatusCode, res)
	}
	for _, m := range res["messages"].([]any) {
		messages = append(messages, m.(map[string]any))
	}
	return messages, res["hasMore"].(bool)
}

func bodies(messages []map[string]any) []string {
	out := []string{}
	for _, m := range messages {
		out = append(out, m["body"].(string))
	}
	return out
}

func TestChatIsSharedPagedAndModerated(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("admin", "Admin", "admin", "AdminPass123!")
	env.createMemberDirect("m2", "Member Two", "member", "MemberPass123!")
	admin := env.newClient()
	admin.login("admin", "AdminPass123!")
	m2 := env.newClient()
	m2.login("m2", "MemberPass123!")

	if resp, _ := env.newClient().doJSON(http.MethodGet, "/api/chat", nil); resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("signed-out read returned %d, want 401", resp.StatusCode)
	}

	_, first := admin.say("  hello everyone  ")
	_, second := m2.say("hi 你好")
	got, hasMore := m2.chat("")
	if !slices.Equal(bodies(got), []string{"hello everyone", "hi 你好"}) || hasMore {
		t.Fatalf("m2 sees %v hasMore=%v", got, hasMore)
	}
	for i, want := range []struct {
		name string
		mine bool
	}{{"Admin", false}, {"Member Two", true}} {
		author := got[i]["author"].(map[string]any)
		if author["displayName"] != want.name || author["isMine"] != want.mine {
			t.Fatalf("message %d author = %v, want %+v", i, author, want)
		}
	}

	if code, _ := m2.say("   "); code != http.StatusBadRequest {
		t.Fatalf("blank message returned %d, want 400", code)
	}
	long := strings.Repeat("好", 50_000)
	if code, _ := m2.say(long); code != http.StatusCreated {
		t.Fatalf("50,000 characters returned %d, want 201", code)
	}
	if last, _ := admin.chat("?limit=1"); last[0]["body"] != long {
		t.Fatalf("long message was cut to %d bytes", len(last[0]["body"].(string)))
	}

	page, hasMore := admin.chat("?limit=1")
	if len(page) != 1 || !hasMore {
		t.Fatalf("limit=1 gave %d messages, hasMore=%v", len(page), hasMore)
	}
	page, hasMore = admin.chat(fmt.Sprintf("?before=%d", second))
	if !slices.Equal(bodies(page), []string{"hello everyone"}) || hasMore {
		t.Fatalf("page before second = %v hasMore=%v", bodies(page), hasMore)
	}

	remove := func(who *testClient, id int64) int {
		resp, _ := who.doJSON(http.MethodDelete, fmt.Sprintf("/api/chat/%d", id), nil)
		return resp.StatusCode
	}
	if code := remove(m2, first); code != http.StatusForbidden {
		t.Fatalf("member deleting another's message returned %d, want 403", code)
	}
	if code := remove(admin, second); code != http.StatusOK {
		t.Fatalf("admin delete returned %d, want 200", code)
	}
	if code := remove(admin, first); code != http.StatusOK {
		t.Fatalf("own delete returned %d, want 200", code)
	}
	if left, _ := m2.chat(""); len(left) != 1 {
		t.Fatalf("expected one message left, got %v", bodies(left))
	}
}

func TestChatThrottlesOneMemberWithoutBlockingOthers(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("a", "A", "member", "MemberPass123!")
	env.createMemberDirect("b", "B", "member", "MemberPass123!")
	a, b := env.newClient(), env.newClient()
	a.login("a", "MemberPass123!")
	b.login("b", "MemberPass123!")

	for i := range 20 {
		if code, _ := a.say(fmt.Sprint(i)); code != http.StatusCreated {
			t.Fatalf("message %d returned %d", i, code)
		}
	}
	if code, _ := a.say("one too many"); code != http.StatusTooManyRequests {
		t.Fatalf("21st message returned %d, want 429", code)
	}
	if code, _ := b.say("still fine"); code != http.StatusCreated {
		t.Fatalf("other member returned %d, want 201", code)
	}
}

func TestLiveEventsAnnounceChatAndTierChanges(t *testing.T) {
	env := newTestEnv(t)
	env.createMemberDirect("a", "A", "member", "MemberPass123!")
	env.createMemberDirect("b", "B", "member", "MemberPass123!")
	a, b := env.newClient(), env.newClient()
	a.login("a", "MemberPass123!")
	b.login("b", "MemberPass123!")
	profile := a.createProfile("Ana")

	stream, err := b.http.Get(b.base + "/api/events")
	if err != nil {
		t.Fatalf("open events: %v", err)
	}
	defer stream.Body.Close()
	lines := make(chan string, 64)
	go func() {
		for sc := bufio.NewScanner(stream.Body); sc.Scan(); {
			lines <- sc.Text()
		}
	}()
	next := func(want string) string {
		t.Helper()
		deadline := time.After(5 * time.Second)
		for {
			select {
			case line := <-lines:
				if strings.Contains(line, want) {
					return line
				}
			case <-deadline:
				t.Fatalf("no live event containing %q", want)
			}
		}
	}

	next("connected")
	_, id := a.say("secret plan")
	if line := next("chat_message"); !strings.Contains(line, fmt.Sprintf(`"chatId":%d`, id)) || strings.Contains(line, "secret") {
		t.Fatalf("chat event should carry the id and never the text: %s", line)
	}
	a.place(profile, "S", 0)
	next("tiers_updated")
}
