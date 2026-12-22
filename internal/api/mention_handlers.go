package api

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/go-chi/chi/v5"
)

type chatMentionView struct {
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	IsMe        bool   `json:"isMe"`
}

func isWordByte(b byte) bool {
	return b == '_' || '0' <= b && b <= '9' || 'a' <= b && b <= 'z' || 'A' <= b && b <= 'Z'
}

// findMentions returns the members tagged as "@username" in body, in order of first appearance.
// The longest username wins, and an "@" inside an email address or a link tags nobody.
// web/src/lib/mentions.ts draws the tags with the same rules.
func findMentions(body string, members []sqlcdb.ListMentionableMembersRow) []sqlcdb.ListMentionableMembersRow {
	var found []sqlcdb.ListMentionableMembersRow
	for i := range len(body) {
		if body[i] != '@' || i > 0 && (isWordByte(body[i-1]) || body[i-1] == '@' || body[i-1] == '/') {
			continue
		}
		rest := body[i+1:]
		var best sqlcdb.ListMentionableMembersRow
		for _, m := range members {
			n := len(m.Username)
			if n > len(best.Username) && n <= len(rest) && strings.EqualFold(rest[:n], m.Username) &&
				(n == len(rest) || !isWordByte(rest[n])) {
				best = m
			}
		}
		if best.ID != "" && !slices.Contains(found, best) {
			found = append(found, best)
		}
	}
	return found
}

// syncMentions makes the stored tags of a message match its text and the message it replies to, whose author
// counts as tagged. It returns the members who were not tagged before. Tagging yourself does nothing.
func syncMentions(ctx context.Context, q *sqlcdb.Queries, messageID int64, authorID, body string, replyTo sql.NullInt64) (added []string, err error) {
	members, err := q.ListMentionableMembers(ctx)
	if err != nil {
		return nil, err
	}
	var wanted []string
	for _, m := range findMentions(body, members) {
		wanted = append(wanted, m.ID)
	}
	if replyTo.Valid {
		original, err := q.GetChatMessage(ctx, replyTo.Int64)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
		active := slices.ContainsFunc(members, func(m sqlcdb.ListMentionableMembersRow) bool { return m.ID == original.MemberID })
		if active && !slices.Contains(wanted, original.MemberID) {
			wanted = append(wanted, original.MemberID)
		}
	}
	rows, err := q.ListChatMentions(ctx, []int64{messageID})
	if err != nil {
		return nil, err
	}
	var stored []string
	for _, m := range rows {
		stored = append(stored, m.MemberID)
		if !slices.Contains(wanted, m.MemberID) {
			if err := q.DeleteChatMention(ctx, sqlcdb.DeleteChatMentionParams{MessageID: messageID, MemberID: m.MemberID}); err != nil {
				return nil, err
			}
		}
	}
	for _, id := range wanted {
		if id == authorID || slices.Contains(stored, id) {
			continue
		}
		if err := q.CreateChatMention(ctx, sqlcdb.CreateChatMentionParams{MessageID: messageID, MemberID: id}); err != nil {
			return nil, err
		}
		added = append(added, id)
	}
	return added, nil
}

func (s *Server) chatMentions(ctx context.Context, viewerID string, messageIDs ...int64) (map[int64][]chatMentionView, error) {
	rows, err := s.Store.Queries.ListChatMentions(ctx, messageIDs)
	if err != nil {
		return nil, err
	}
	byMessage := make(map[int64][]chatMentionView, len(messageIDs))
	for _, id := range messageIDs {
		byMessage[id] = []chatMentionView{}
	}
	for _, m := range rows {
		byMessage[m.MessageID] = append(byMessage[m.MessageID], chatMentionView{
			Username: m.Username, DisplayName: m.DisplayName, IsMe: m.MemberID == viewerID,
		})
	}
	return byMessage, nil
}

// handleListMentionable lists the active members the viewer can tag, which is everyone else.
func (s *Server) handleListMentionable(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	rows, err := s.Store.Queries.ListMentionableMembers(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list members")
		return
	}
	members := []chatMentionView{}
	for _, m := range rows {
		if m.ID != u.MemberID {
			members = append(members, chatMentionView{Username: m.Username, DisplayName: m.DisplayName})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"members": members})
}

// handleUnseenMentions lists the messages that tag the viewer and have not been on their screen, oldest first,
// with the newest one in full so it can be announced.
func (s *Server) handleUnseenMentions(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	ids, err := s.Store.Queries.ListUnseenMentions(r.Context(), u.MemberID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load mentions")
		return
	}
	var latest *chatMessageView
	if len(ids) > 0 {
		latest, err = s.chatMessage(r.Context(), u.MemberID, ids[len(ids)-1])
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusInternalServerError, "failed to load mentions")
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"ids": ids, "latest": latest})
}

func (s *Server) handleMentionSeen(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	id, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid message id")
		return
	}
	if err := s.Store.Queries.MarkMentionSeen(r.Context(), sqlcdb.MarkMentionSeenParams{MessageID: id, MemberID: u.MemberID}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to mark mention as seen")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
