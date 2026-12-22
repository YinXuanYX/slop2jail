package api_test

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
)

func newChatTrio(t *testing.T) (ana, bob, cat *testClient) {
	env := newTestEnv(t)
	clients := []*testClient{}
	for _, name := range []string{"ana", "bob", "cat"} {
		role := "member"
		if name == "cat" {
			role = "admin"
		}
		env.createMemberDirect(name, strings.ToUpper(name), role, "MemberPass123!")
		c := env.newClient()
		c.login(name, "MemberPass123!")
		clients = append(clients, c)
	}
	return clients[0], clients[1], clients[2]
}

func (c *testClient) reply(body string, to int64) (int, map[string]any) {
	c.t.Helper()
	resp, res := c.doJSON(http.MethodPost, "/api/chat", map[string]any{"body": body, "replyTo": to})
	message, _ := res["message"].(map[string]any)
	return resp.StatusCode, message
}

func (c *testClient) edit(id int64, body string) (int, map[string]any) {
	c.t.Helper()
	resp, res := c.doJSON(http.MethodPatch, fmt.Sprintf("/api/chat/%d", id), map[string]any{"body": body})
	message, _ := res["message"].(map[string]any)
	return resp.StatusCode, message
}

func (c *testClient) react(id int64, emoji string, on bool) (int, map[string]any) {
	c.t.Helper()
	resp, res := c.doJSON(http.MethodPost, fmt.Sprintf("/api/chat/%d/reactions", id), map[string]any{"emoji": emoji, "on": on})
	message, _ := res["message"].(map[string]any)
	return resp.StatusCode, message
}

func TestReplyQuotesTheOriginalAndTellsItsAuthor(t *testing.T) {
	ana, bob, cat := newChatTrio(t)
	_, original := ana.say("@cat " + strings.Repeat("好", 500))

	code, message := bob.reply("sure", original)
	if code != http.StatusCreated {
		t.Fatalf("reply returned %d", code)
	}
	id := int64(message["id"].(float64))
	quote := message["replyTo"].(map[string]any)
	if int64(quote["id"].(float64)) != original || quote["author"].(map[string]any)["displayName"] != "ANA" ||
		len([]rune(quote["body"].(string))) != 200 || !slices.Equal(tagged(quote), []string{"cat"}) {
		t.Fatalf("quote = %v", quote)
	}
	ids, latest := ana.unseen()
	if !slices.Equal(ids, []int64{id}) || latest["replyTo"].(map[string]any)["author"].(map[string]any)["isMine"] != true {
		t.Fatalf("ana has unseen %v, latest %v", ids, latest)
	}
	if ids, _ := cat.unseen(); slices.Contains(ids, id) {
		t.Fatal("cat is tagged in the original only, but was told about the reply")
	}

	ana.reply("to myself", original)
	if ids, _ := ana.unseen(); len(ids) != 1 {
		t.Fatalf("replying to yourself notified you: %v", ids)
	}

	if resp, _ := ana.doJSON(http.MethodDelete, fmt.Sprintf("/api/chat/%d", original), nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("delete returned %d", resp.StatusCode)
	}
	page, _ := bob.chat("")
	if page[0]["body"] != "sure" || page[0]["replyTo"].(map[string]any)["author"] != nil {
		t.Fatalf("a reply should stay and show its original as deleted, got %v", page[0])
	}
	if code, _ := bob.reply("too late", original); code != http.StatusConflict {
		t.Fatalf("replying to a deleted message returned %d, want 409", code)
	}
}

func TestEditIsForTheAuthorAndTellsOnlyNewlyTaggedMembers(t *testing.T) {
	ana, bob, cat := newChatTrio(t)
	_, id := ana.say("hi @bob")
	if ids, _ := bob.unseen(); len(ids) != 1 {
		t.Fatalf("bob has unseen %v", ids)
	}
	bob.doJSON(http.MethodPost, fmt.Sprintf("/api/chat/%d/seen", id), nil)

	if code, _ := cat.edit(id, "admin was here"); code != http.StatusForbidden {
		t.Fatalf("an admin editing another's message returned %d, want 403", code)
	}
	if code, _ := ana.edit(id, "  "); code != http.StatusBadRequest {
		t.Fatalf("emptying a message returned %d, want 400", code)
	}
	if _, same := ana.edit(id, "hi @bob"); same["editedAt"] != nil {
		t.Fatal("saving without a change marked the message as edited")
	}
	code, message := ana.edit(id, " hi @bob and @cat ")
	if code != http.StatusOK || message["body"] != "hi @bob and @cat" || message["editedAt"] == nil {
		t.Fatalf("edit returned %d %v", code, message)
	}
	if ids, _ := bob.unseen(); len(ids) != 0 {
		t.Fatalf("the edit told bob again: %v", ids)
	}
	if ids, _ := cat.unseen(); !slices.Equal(ids, []int64{id}) {
		t.Fatalf("cat has unseen %v, want the edited message", ids)
	}
	ana.edit(id, "never mind")
	if ids, _ := cat.unseen(); len(ids) != 0 {
		t.Fatalf("removing the tag left cat with %v", ids)
	}

	_, sent := ana.sayWithFiles("caption", testFile{"a.txt", []byte("x")})
	fileID := int64(sent["message"].(map[string]any)["id"].(float64))
	if code, _ := ana.edit(fileID, ""); code != http.StatusOK {
		t.Fatalf("clearing a caption returned %d, want 200", code)
	}
	if code, _ := ana.edit(99999, "x"); code != http.StatusNotFound {
		t.Fatalf("editing a missing message returned %d, want 404", code)
	}
}

func TestReactionsAreCountedPerMember(t *testing.T) {
	ana, bob, _ := newChatTrio(t)
	_, id := ana.say("hi")
	bob.react(id, "🔥", true)
	bob.react(id, "🔥", true)
	bob.react(id, "👍", true)
	code, message := ana.react(id, "🔥", true)
	if got := fmt.Sprint(message["reactions"]); code != http.StatusOK ||
		got != "[map[emoji:🔥 mine:true names:[BOB ANA]] map[emoji:👍 mine:false names:[BOB]]]" {
		t.Fatalf("reactions = %d %s", code, got)
	}
	bob.react(id, "👍", false)
	if _, message = bob.react(id, "🔥", false); fmt.Sprint(message["reactions"]) != "[map[emoji:🔥 mine:false names:[ANA]]]" {
		t.Fatalf("after bob took his back: %v", message["reactions"])
	}
	if code, _ := bob.react(id, "<b>", true); code != http.StatusBadRequest {
		t.Fatalf("unknown reaction returned %d, want 400", code)
	}
	ana.doJSON(http.MethodDelete, fmt.Sprintf("/api/chat/%d", id), nil)
	if code, _ := bob.react(id, "🔥", true); code != http.StatusNotFound {
		t.Fatalf("reacting to a deleted message returned %d, want 404", code)
	}
}
