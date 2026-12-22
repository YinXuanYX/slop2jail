package api_test

import (
	"bufio"
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"
)

func (c *testClient) unseen() (ids []int64, latest map[string]any) {
	c.t.Helper()
	resp, res := c.doJSON(http.MethodGet, "/api/chat/mentions", nil)
	if resp.StatusCode != http.StatusOK {
		c.t.Fatalf("list mentions: %d %v", resp.StatusCode, res)
	}
	for _, id := range res["ids"].([]any) {
		ids = append(ids, int64(id.(float64)))
	}
	latest, _ = res["latest"].(map[string]any)
	return ids, latest
}

func tagged(message map[string]any) []string {
	out := []string{}
	for _, m := range message["mentions"].([]any) {
		mention := m.(map[string]any)
		name := mention["username"].(string)
		if mention["isMe"].(bool) {
			name += "(me)"
		}
		out = append(out, name)
	}
	return out
}

func TestMentionsFindTheRightMembers(t *testing.T) {
	env := newTestEnv(t)
	for _, name := range []string{"ana", "bob", "bob.smith", "bobby"} {
		env.createMemberDirect(name, strings.ToUpper(name), "member", "MemberPass123!")
	}
	gone := env.createMemberDirect("gone", "Gone", "member", "MemberPass123!")
	if _, err := env.store.DB.ExecContext(context.Background(), `UPDATE members SET is_active = 0 WHERE id = ?`, gone.ID); err != nil {
		t.Fatal(err)
	}
	ana := env.newClient()
	ana.login("ana", "MemberPass123!")

	for body, want := range map[string][]string{
		"@bob hi":                    {"bob"},
		"hi @BOB, ok?":               {"bob"},
		"done @bob.":                 {"bob"},
		"你好@bob你好":                   {"bob"},
		"@bob.smith and @bobby":      {"bob.smith", "bobby"},
		"@bobby @bob @bob":           {"bobby", "bob"},
		"@bobcat @bob_ @nobody":      {},
		"mail me at x@bob or a/@bob": {},
		"@@bob @":                    {},
		"@ana that is me":            {},
		"@gone left":                 {},
	} {
		if code, _ := ana.say(body); code != http.StatusCreated {
			t.Fatalf("%q returned %d", body, code)
		}
		last, _ := ana.chat("?limit=1")
		if got := tagged(last[0]); !slices.Equal(got, want) {
			t.Errorf("%q tags %v, want %v", body, got, want)
		}
	}

	_, res := ana.doJSON(http.MethodGet, "/api/chat/members", nil)
	names := []string{}
	for _, m := range res["members"].([]any) {
		names = append(names, m.(map[string]any)["username"].(string))
	}
	if !slices.Equal(names, []string{"bob", "bob.smith", "bobby"}) {
		t.Fatalf("ana can tag %v, want every other active member", names)
	}
}

func TestMentionsStayUnseenUntilTheTaggedMemberSeesThem(t *testing.T) {
	env := newTestEnv(t)
	for _, name := range []string{"ana", "bob", "cat"} {
		env.createMemberDirect(name, strings.ToUpper(name), "member", "MemberPass123!")
	}
	ana, bob, cat := env.newClient(), env.newClient(), env.newClient()
	ana.login("ana", "MemberPass123!")
	bob.login("bob", "MemberPass123!")
	cat.login("cat", "MemberPass123!")

	_, first := ana.say("@bob one")
	_, second := ana.say("@bob @cat two")
	ana.say("nobody")

	ids, latest := bob.unseen()
	if !slices.Equal(ids, []int64{first, second}) || latest["body"] != "@bob @cat two" {
		t.Fatalf("bob has unseen %v, latest %v", ids, latest)
	}
	if got := tagged(latest); !slices.Equal(got, []string{"bob(me)", "cat"}) {
		t.Fatalf("latest tags %v", got)
	}

	see := func(who *testClient, id int64) {
		t.Helper()
		if resp, _ := who.doJSON(http.MethodPost, fmt.Sprintf("/api/chat/%d/seen", id), nil); resp.StatusCode != http.StatusOK {
			t.Fatalf("seen returned %d", resp.StatusCode)
		}
	}
	see(bob, second)
	if ids, _ := bob.unseen(); !slices.Equal(ids, []int64{first}) {
		t.Fatalf("bob has unseen %v after seeing the second", ids)
	}
	if ids, _ := cat.unseen(); !slices.Equal(ids, []int64{second}) {
		t.Fatalf("bob seeing a message changed cat's list to %v", ids)
	}

	ana.doJSON(http.MethodDelete, fmt.Sprintf("/api/chat/%d", first), nil)
	if ids, latest := bob.unseen(); len(ids) != 0 || latest != nil {
		t.Fatalf("bob still has %v, %v after the message was deleted", ids, latest)
	}
}

func TestOnlyTheTaggedMemberIsToldLive(t *testing.T) {
	env := newTestEnv(t)
	for _, name := range []string{"ana", "bob", "cat"} {
		env.createMemberDirect(name, strings.ToUpper(name), "member", "MemberPass123!")
	}
	chatEvent := func(username string) <-chan string {
		c := env.newClient()
		c.login(username, "MemberPass123!")
		stream, err := c.http.Get(c.base + "/api/events")
		if err != nil {
			t.Fatalf("open events: %v", err)
		}
		t.Cleanup(func() { _ = stream.Body.Close() })
		found := make(chan string, 1)
		ready := make(chan struct{})
		go func() {
			for sc := bufio.NewScanner(stream.Body); sc.Scan(); {
				if strings.Contains(sc.Text(), "event: connected") {
					close(ready)
				}
				if strings.Contains(sc.Text(), "chat_message") {
					found <- sc.Text()
					return
				}
			}
		}()
		<-ready
		return found
	}
	bob, cat := chatEvent("bob"), chatEvent("cat")
	ana := env.newClient()
	ana.login("ana", "MemberPass123!")
	ana.say("@bob psst")

	for name, events := range map[string]<-chan string{"bob": bob, "cat": cat} {
		select {
		case line := <-events:
			if got := strings.Contains(line, `"mentioned":true`); got != (name == "bob") {
				t.Errorf("%s was told %s", name, line)
			}
		case <-time.After(5 * time.Second):
			t.Fatalf("%s got no chat event", name)
		}
	}
}
