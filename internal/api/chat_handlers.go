package api

import (
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/go-chi/chi/v5"
)

const (
	chatPageSize = 50
	chatMaxRunes = 1000
)

type chatMessageView struct {
	ID        int64      `json:"id"`
	Body      string     `json:"body"`
	Author    AuthorView `json:"author"`
	CreatedAt string     `json:"createdAt"`
}

// handleListChat returns one page of messages, oldest first, ending just before ?before (default: the newest).
func (s *Server) handleListChat(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	before := int64(math.MaxInt64)
	if raw := r.URL.Query().Get("before"); raw != "" {
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil {
			writeError(w, http.StatusBadRequest, "before must be a message id")
			return
		}
		before = id
	}
	limit := parseIntDefault(r.URL.Query().Get("limit"), chatPageSize, 1, chatPageSize)

	// One extra row tells the client whether older messages exist.
	rows, err := s.Store.Queries.ListChatMessages(r.Context(), sqlcdb.ListChatMessagesParams{
		BeforeID: before,
		MaxRows:  int64(limit) + 1,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load chat")
		return
	}
	hasMore := len(rows) > limit
	rows = rows[:min(len(rows), limit)]
	slices.Reverse(rows)

	messages := make([]chatMessageView, 0, len(rows))
	for _, m := range rows {
		messages = append(messages, chatMessageView{
			ID:        m.ID,
			Body:      m.Body,
			Author:    sanitizeAuthor(m.MemberID, m.DisplayName, m.Username, false, u.MemberID),
			CreatedAt: m.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"messages": messages, "hasMore": hasMore})
}

func (s *Server) handleSendChat(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		Body string `json:"body"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid chat message")
		return
	}
	body := strings.TrimSpace(req.Body)
	if body == "" || utf8.RuneCountInString(body) > chatMaxRunes {
		writeError(w, http.StatusBadRequest, "message must be 1-1000 characters")
		return
	}
	if !s.ChatLim.Allow(u.MemberID) {
		writeError(w, http.StatusTooManyRequests, "You are sending messages too fast. Wait a few seconds.")
		return
	}
	m, err := s.Store.Queries.CreateChatMessage(r.Context(), sqlcdb.CreateChatMessageParams{
		MemberID:  u.MemberID,
		Body:      body,
		CreatedAt: auth.NowUTC(),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to send message")
		return
	}
	s.Hub.BroadcastChat("chat_message", m.ID)
	writeJSON(w, http.StatusCreated, map[string]any{"message": chatMessageView{
		ID:        m.ID,
		Body:      m.Body,
		Author:    sanitizeAuthor(u.MemberID, u.DisplayName, u.Username, false, u.MemberID),
		CreatedAt: m.CreatedAt,
	}})
}

func (s *Server) handleDeleteChat(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	id, err := strconv.ParseInt(chi.URLParam(r, "messageId"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid message id")
		return
	}
	m, err := s.Store.Queries.GetChatMessage(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusNotFound, "message not found")
		return
	}
	if m.MemberID != u.MemberID && u.Role != "admin" {
		writeError(w, http.StatusForbidden, "you can only delete your own messages")
		return
	}
	if err := s.Store.Queries.DeleteChatMessage(r.Context(), id); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete message")
		return
	}
	s.Hub.BroadcastChat("chat_deleted", id)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
