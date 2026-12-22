package api

import (
	"context"
	"database/sql"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/go-chi/chi/v5"
)

// chatEmoji are the reactions the client offers. Keep in step with REACTIONS in web/src/components/chat/MessageMenu.tsx.
var chatEmoji = []string{"👍", "❤️", "😂", "😮", "😢", "🔥", "💀"}

type chatReactionView struct {
	Emoji string   `json:"emoji"`
	Names []string `json:"names"`
	Mine  bool     `json:"mine"`
}

// chatQuoteView is the start of the message being replied to. Author is nil once that message is deleted.
type chatQuoteView struct {
	ID             int64             `json:"id"`
	Author         *AuthorView       `json:"author"`
	Body           string            `json:"body"`
	Mentions       []chatMentionView `json:"mentions"`
	AttachmentName string            `json:"attachmentName,omitempty"`
}

func (s *Server) chatReactions(ctx context.Context, viewerID string, messageIDs ...int64) (map[int64][]chatReactionView, error) {
	rows, err := s.Store.Queries.ListChatReactions(ctx, messageIDs)
	if err != nil {
		return nil, err
	}
	byMessage := make(map[int64][]chatReactionView, len(messageIDs))
	for _, id := range messageIDs {
		byMessage[id] = []chatReactionView{}
	}
	for _, row := range rows {
		list := byMessage[row.MessageID]
		i := slices.IndexFunc(list, func(v chatReactionView) bool { return v.Emoji == row.Emoji })
		if i < 0 {
			i = len(list)
			list = append(list, chatReactionView{Emoji: row.Emoji})
		}
		list[i].Names = append(list[i].Names, row.DisplayName)
		list[i].Mine = list[i].Mine || row.MemberID == viewerID
		byMessage[row.MessageID] = list
	}
	return byMessage, nil
}

func (s *Server) chatQuotes(ctx context.Context, viewerID string, messageIDs ...int64) (map[int64]*chatQuoteView, error) {
	quotes := make(map[int64]*chatQuoteView, len(messageIDs))
	if len(messageIDs) == 0 {
		return quotes, nil
	}
	rows, err := s.Store.Queries.ListChatQuotes(ctx, messageIDs)
	if err != nil {
		return nil, err
	}
	mentions, err := s.chatMentions(ctx, viewerID, messageIDs...)
	if err != nil {
		return nil, err
	}
	attachments, err := s.chatAttachments(ctx, messageIDs...)
	if err != nil {
		return nil, err
	}
	for _, id := range messageIDs {
		quotes[id] = &chatQuoteView{ID: id, Mentions: []chatMentionView{}}
	}
	for _, m := range rows {
		author := sanitizeAuthor(m.MemberID, m.DisplayName, m.Username, false, viewerID)
		quotes[m.ID] = &chatQuoteView{ID: m.ID, Author: &author, Body: m.Body, Mentions: mentions[m.ID]}
		if files := attachments[m.ID]; len(files) > 0 {
			quotes[m.ID].AttachmentName = files[0].Name
		}
	}
	return quotes, nil
}

// chatMessageFromURL loads the message named in the URL, or writes the error response and returns false.
func (s *Server) chatMessageFromURL(w http.ResponseWriter, r *http.Request) (m sqlcdb.ChatMessage, ok bool) {
	id, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid message id")
		return m, false
	}
	m, err = s.Store.Queries.GetChatMessage(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "That message was deleted.")
		return m, false
	}
	return m, true
}

// handleEditChat replaces the text of the viewer's own message. Members it newly tags are told, the others are not.
func (s *Server) handleEditChat(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		Body string `json:"body"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid message, or the text is over 1 MB")
		return
	}
	m, ok := s.chatMessageFromURL(w, r)
	if !ok {
		return
	}
	if m.MemberID != u.MemberID {
		writeError(w, http.StatusForbidden, "you can only edit your own messages")
		return
	}
	body := strings.TrimSpace(req.Body)
	if body == "" {
		attachments, err := s.chatAttachments(r.Context(), m.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to load chat attachments")
			return
		}
		if len(attachments[m.ID]) == 0 {
			writeError(w, http.StatusBadRequest, "A message cannot be empty. Delete it instead.")
			return
		}
	}
	if body != m.Body {
		added, err := s.updateChatMessage(r.Context(), m, body)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to edit message")
			return
		}
		s.Hub.BroadcastChat("chat_updated", m.ID, added...)
	}
	s.writeChatMessage(w, r, http.StatusOK, m.ID)
}

func (s *Server) updateChatMessage(ctx context.Context, m sqlcdb.ChatMessage, body string) (added []string, err error) {
	tx, err := s.Store.DB.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)
	if err := q.UpdateChatMessage(ctx, sqlcdb.UpdateChatMessageParams{
		Body: body, EditedAt: sql.NullString{String: auth.NowUTC(), Valid: true}, ID: m.ID,
	}); err != nil {
		return nil, err
	}
	added, err = syncMentions(ctx, q, m.ID, m.MemberID, body, m.ReplyTo)
	if err != nil {
		return nil, err
	}
	return added, tx.Commit()
}

// handleReactToChat sets or clears one of the viewer's reactions. Repeating a request changes nothing.
func (s *Server) handleReactToChat(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		Emoji string `json:"emoji"`
		On    bool   `json:"on"`
	}
	if err := decodeJSON(r, &req); err != nil || !slices.Contains(chatEmoji, req.Emoji) {
		writeError(w, http.StatusBadRequest, "unknown reaction")
		return
	}
	m, ok := s.chatMessageFromURL(w, r)
	if !ok {
		return
	}
	var err error
	if req.On {
		err = s.Store.Queries.AddChatReaction(r.Context(), sqlcdb.AddChatReactionParams{MessageID: m.ID, MemberID: u.MemberID, Emoji: req.Emoji})
	} else {
		err = s.Store.Queries.RemoveChatReaction(r.Context(), sqlcdb.RemoveChatReactionParams{MessageID: m.ID, MemberID: u.MemberID, Emoji: req.Emoji})
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save reaction")
		return
	}
	s.Hub.BroadcastChat("chat_updated", m.ID)
	s.writeChatMessage(w, r, http.StatusOK, m.ID)
}
