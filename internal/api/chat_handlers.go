package api

import (
	"context"
	"fmt"
	"math"
	"mime"
	"mime/multipart"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/YinXuanYX/slop2jail/internal/uploads"
	"github.com/go-chi/chi/v5"
)

const (
	chatPageSize = 50
	chatMaxFiles = 4
)

type chatAttachmentView struct {
	ID     string `json:"id"`
	URL    string `json:"url"`
	Name   string `json:"name"`
	Size   int64  `json:"size"`
	Width  int64  `json:"width,omitempty"`
	Height int64  `json:"height,omitempty"`
}

type chatMessageView struct {
	ID          int64                `json:"id"`
	Body        string               `json:"body"`
	Attachments []chatAttachmentView `json:"attachments"`
	Author      AuthorView           `json:"author"`
	CreatedAt   string               `json:"createdAt"`
}

func (s *Server) chatAttachments(ctx context.Context, messageIDs ...int64) (map[int64][]chatAttachmentView, error) {
	rows, err := s.Store.Queries.ListChatAttachments(ctx, messageIDs)
	if err != nil {
		return nil, err
	}
	byMessage := make(map[int64][]chatAttachmentView, len(messageIDs))
	for _, id := range messageIDs {
		byMessage[id] = []chatAttachmentView{}
	}
	for _, a := range rows {
		byMessage[a.MessageID] = append(byMessage[a.MessageID], chatAttachmentView{
			ID: a.ID, URL: "/api/chat/attachments/" + a.ID, Name: a.Name, Size: a.Size, Width: a.Width, Height: a.Height,
		})
	}
	return byMessage, nil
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

	ids := make([]int64, 0, len(rows))
	for _, m := range rows {
		ids = append(ids, m.ID)
	}
	attachments, err := s.chatAttachments(r.Context(), ids...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load chat attachments")
		return
	}

	messages := make([]chatMessageView, 0, len(rows))
	for _, m := range rows {
		messages = append(messages, chatMessageView{
			ID:          m.ID,
			Body:        m.Body,
			Attachments: attachments[m.ID],
			Author:      sanitizeAuthor(m.MemberID, m.DisplayName, m.Username, false, u.MemberID),
			CreatedAt:   m.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"messages": messages, "hasMore": hasMore})
}

// readChatForm accepts plain JSON, or a multipart form when files are attached.
func readChatForm(w http.ResponseWriter, r *http.Request) (body string, files []*multipart.FileHeader, err error) {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/form-data") {
		var req struct {
			Body string `json:"body"`
		}
		if err := decodeJSON(r, &req); err != nil {
			return "", nil, fmt.Errorf("invalid chat message")
		}
		return req.Body, nil, nil
	}
	r.Body = http.MaxBytesReader(w, r.Body, chatMaxFiles*uploads.MaxChatFileBytes+64*1024)
	// Anything past 1 MB waits in a temp file, which keeps large uploads out of memory.
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		return "", nil, fmt.Errorf("attachments are too large or the upload was interrupted")
	}
	files = r.MultipartForm.File["files"]
	if len(files) > chatMaxFiles {
		return "", nil, fmt.Errorf("attach at most %d files", chatMaxFiles)
	}
	for _, f := range files {
		if f.Size == 0 {
			return "", nil, fmt.Errorf("%s is empty", f.Filename)
		}
		if f.Size > uploads.MaxChatFileBytes {
			return "", nil, fmt.Errorf("%s is larger than %d MB", f.Filename, uploads.MaxChatFileBytes>>20)
		}
	}
	return r.FormValue("body"), files, nil
}

func (s *Server) handleSendChat(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	body, files, err := readChatForm(w, r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	body = strings.TrimSpace(body)
	if body == "" && len(files) == 0 {
		writeError(w, http.StatusBadRequest, "write a message or attach a file")
		return
	}
	if !s.ChatLim.Allow(u.MemberID) {
		writeError(w, http.StatusTooManyRequests, "You are sending messages too fast. Wait a few seconds.")
		return
	}

	m, err := s.saveChatMessage(r.Context(), u.MemberID, body, files)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to send message")
		return
	}
	attachments, err := s.chatAttachments(r.Context(), m.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load chat attachments")
		return
	}
	s.Hub.BroadcastChat("chat_message", m.ID)
	writeJSON(w, http.StatusCreated, map[string]any{"message": chatMessageView{
		ID:          m.ID,
		Body:        m.Body,
		Attachments: attachments[m.ID],
		Author:      sanitizeAuthor(u.MemberID, u.DisplayName, u.Username, false, u.MemberID),
		CreatedAt:   m.CreatedAt,
	}})
}

// saveChatMessage stores the message with all of its files, or nothing.
func (s *Server) saveChatMessage(ctx context.Context, memberID, body string, files []*multipart.FileHeader) (msg sqlcdb.ChatMessage, err error) {
	// Files are written before the transaction, so a slow disk never holds the only database connection.
	saved := make([]uploads.ChatFile, 0, len(files))
	defer func() {
		if err != nil {
			for _, f := range saved {
				s.Uploads.Delete(f.ID)
			}
		}
	}()
	for _, header := range files {
		src, err := header.Open()
		if err != nil {
			return msg, err
		}
		f, err := s.Uploads.SaveChatFile(src)
		_ = src.Close()
		if err != nil {
			return msg, err
		}
		saved = append(saved, f)
	}

	tx, err := s.Store.DB.BeginTx(ctx, nil)
	if err != nil {
		return msg, err
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)
	msg, err = q.CreateChatMessage(ctx, sqlcdb.CreateChatMessageParams{
		MemberID:  memberID,
		Body:      body,
		CreatedAt: auth.NowUTC(),
	})
	if err != nil {
		return msg, err
	}
	for i, f := range saved {
		if err := q.CreateChatAttachment(ctx, sqlcdb.CreateChatAttachmentParams{
			ID: f.ID, MessageID: msg.ID, Name: files[i].Filename, Mime: f.Mime,
			Size: f.Size, Width: int64(f.Width), Height: int64(f.Height),
		}); err != nil {
			return msg, err
		}
	}
	return msg, tx.Commit()
}

func (s *Server) handleServeChatAttachment(w http.ResponseWriter, r *http.Request) {
	a, err := s.Store.Queries.GetChatAttachment(r.Context(), chi.URLParam(r, "attachmentId"))
	if err != nil {
		writeError(w, http.StatusNotFound, "attachment not found")
		return
	}
	// Only verified images open in the browser. Anything else, HTML included, can only be downloaded.
	disposition := "attachment"
	if a.Width > 0 {
		disposition = "inline"
	}
	w.Header().Set("Content-Type", a.Mime)
	w.Header().Set("Content-Disposition", mime.FormatMediaType(disposition, map[string]string{"filename": a.Name}))
	w.Header().Set("Cache-Control", "private, max-age=3600")
	http.ServeFile(w, r, s.Uploads.ChatFilePath(a.ID))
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
	attachments, err := s.chatAttachments(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load chat attachments")
		return
	}
	if err := s.Store.Queries.DeleteChatMessage(r.Context(), id); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete message")
		return
	}
	for _, a := range attachments[id] {
		s.Uploads.Delete(a.ID)
	}
	s.Hub.BroadcastChat("chat_deleted", id)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
