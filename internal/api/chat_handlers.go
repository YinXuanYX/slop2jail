package api

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"math"
	"mime"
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
)

type chatAttachmentView struct {
	ID     string `json:"id"`
	URL    string `json:"url"`
	Name   string `json:"name"`
	Mime   string `json:"mime"`
	Size   int64  `json:"size"`
	Width  int64  `json:"width,omitempty"`
	Height int64  `json:"height,omitempty"`
}

type chatMessageView struct {
	ID          int64                `json:"id"`
	Body        string               `json:"body"`
	Attachments []chatAttachmentView `json:"attachments"`
	Mentions    []chatMentionView    `json:"mentions"`
	Author      AuthorView           `json:"author"`
	CreatedAt   string               `json:"createdAt"`
	EditedAt    string               `json:"editedAt,omitempty"`
	ReplyTo     *chatQuoteView       `json:"replyTo,omitempty"`
	Reactions   []chatReactionView   `json:"reactions"`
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
			ID: a.ID, URL: "/api/chat/attachments/" + a.ID, Name: a.Name, Mime: a.Mime, Size: a.Size, Width: a.Width, Height: a.Height,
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

	messages, hasMore, err := s.chatPage(r.Context(), u.MemberID, before, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load chat")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"messages": messages, "hasMore": hasMore})
}

// chatPage loads up to limit messages older than before, oldest first, as viewerID sees them.
func (s *Server) chatPage(ctx context.Context, viewerID string, before int64, limit int) (messages []chatMessageView, hasMore bool, err error) {
	// One extra row tells the client whether older messages exist.
	rows, err := s.Store.Queries.ListChatMessages(ctx, sqlcdb.ListChatMessagesParams{
		BeforeID: before,
		MaxRows:  int64(limit) + 1,
	})
	if err != nil {
		return nil, false, err
	}
	hasMore = len(rows) > limit
	rows = rows[:min(len(rows), limit)]
	slices.Reverse(rows)

	ids := make([]int64, 0, len(rows))
	var quotedIDs []int64
	for _, m := range rows {
		ids = append(ids, m.ID)
		if m.ReplyTo.Valid {
			quotedIDs = append(quotedIDs, m.ReplyTo.Int64)
		}
	}
	attachments, err := s.chatAttachments(ctx, ids...)
	if err != nil {
		return nil, false, err
	}
	mentions, err := s.chatMentions(ctx, viewerID, ids...)
	if err != nil {
		return nil, false, err
	}

	reactions, err := s.chatReactions(ctx, viewerID, ids...)
	if err != nil {
		return nil, false, err
	}
	quotes, err := s.chatQuotes(ctx, viewerID, quotedIDs...)
	if err != nil {
		return nil, false, err
	}

	messages = make([]chatMessageView, 0, len(rows))
	for _, m := range rows {
		messages = append(messages, chatMessageView{
			ID:          m.ID,
			Body:        m.Body,
			Attachments: attachments[m.ID],
			Mentions:    mentions[m.ID],
			Author:      sanitizeAuthor(m.MemberID, m.DisplayName, m.Username, false, viewerID),
			CreatedAt:   m.CreatedAt,
			EditedAt:    m.EditedAt.String,
			ReplyTo:     quotes[m.ReplyTo.Int64],
			Reactions:   reactions[m.ID],
		})
	}
	return messages, hasMore, nil
}

// chatMessage loads one message as viewerID sees it.
func (s *Server) chatMessage(ctx context.Context, viewerID string, id int64) (*chatMessageView, error) {
	page, _, err := s.chatPage(ctx, viewerID, id+1, 1)
	if err != nil {
		return nil, err
	}
	if len(page) == 0 || page[0].ID != id {
		return nil, sql.ErrNoRows
	}
	return &page[0], nil
}

type chatUpload struct {
	uploads.ChatFile
	name string
}

type chatDraft struct {
	body    string
	replyTo sql.NullInt64
	files   []chatUpload
}

// readChatForm accepts plain JSON, or a multipart form when files are attached. Files have no size limit:
// they stream to disk as they arrive, so memory use stays flat. The caller owns the returned files, even on error.
func (s *Server) readChatForm(r *http.Request) (draft chatDraft, err error) {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/form-data") {
		var req struct {
			Body    string `json:"body"`
			ReplyTo int64  `json:"replyTo"`
		}
		err := decodeJSON(r, &req)
		draft.body = req.Body
		draft.replyTo = sql.NullInt64{Int64: req.ReplyTo, Valid: req.ReplyTo != 0}
		return draft, err
	}
	form, err := r.MultipartReader()
	if err != nil {
		return draft, err
	}
	for {
		part, err := form.NextPart()
		if err == io.EOF {
			return draft, nil
		}
		if err != nil {
			return draft, err
		}
		switch part.FormName() {
		case "replyTo":
			text, err := io.ReadAll(io.LimitReader(part, 32))
			if err != nil {
				return draft, err
			}
			id, err := strconv.ParseInt(string(text), 10, 64)
			if err != nil {
				return draft, err
			}
			draft.replyTo = sql.NullInt64{Int64: id, Valid: true}
		case "body":
			text, err := io.ReadAll(http.MaxBytesReader(nil, part, 1<<20))
			if err != nil {
				return draft, err
			}
			draft.body = string(text)
		case "files":
			f, err := s.Uploads.SaveChatFile(part, part.Header.Get("Content-Type"))
			if err != nil {
				return draft, err
			}
			draft.files = append(draft.files, chatUpload{f, part.FileName()})
		}
	}
}

func (s *Server) handleSendChat(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	if !s.ChatLim.Allow(u.MemberID) {
		writeError(w, http.StatusTooManyRequests, "You are sending messages too fast. Wait a few seconds.")
		return
	}
	draft, err := s.readChatForm(r)
	sent := false
	defer func() {
		if !sent {
			for _, f := range draft.files {
				s.Uploads.DeleteChatFile(f.ID)
			}
		}
	}()
	if err != nil {
		writeError(w, http.StatusBadRequest, "The message did not arrive. The upload was cut off, the text is over 1 MB, or the server is out of space.")
		return
	}
	draft.body = strings.TrimSpace(draft.body)
	if draft.body == "" && len(draft.files) == 0 {
		writeError(w, http.StatusBadRequest, "write a message or attach a file")
		return
	}

	id, mentioned, err := s.saveChatMessage(r.Context(), u.MemberID, draft)
	if errors.Is(err, errReplyGone) {
		writeError(w, http.StatusConflict, "The message you are replying to was deleted.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to send message")
		return
	}
	sent = true
	s.Hub.BroadcastChat("chat_message", id, mentioned...)
	s.writeChatMessage(w, r, http.StatusCreated, id)
}

func (s *Server) writeChatMessage(w http.ResponseWriter, r *http.Request, status int, id int64) {
	u, _ := auth.UserFromContext(r.Context())
	m, err := s.chatMessage(r.Context(), u.MemberID, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load message")
		return
	}
	writeJSON(w, status, map[string]any{"message": m})
}

var errReplyGone = errors.New("replied-to message is gone")

// saveChatMessage records the message with all of its files and tags, or nothing. mentioned holds the ids of
// the members it notifies.
func (s *Server) saveChatMessage(ctx context.Context, memberID string, draft chatDraft) (id int64, mentioned []string, err error) {
	for _, f := range draft.files {
		if err := s.Uploads.KeepChatFile(f.ID); err != nil {
			return 0, nil, err
		}
	}
	tx, err := s.Store.DB.BeginTx(ctx, nil)
	if err != nil {
		return 0, nil, err
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)
	if draft.replyTo.Valid {
		if _, err := q.GetChatMessage(ctx, draft.replyTo.Int64); errors.Is(err, sql.ErrNoRows) {
			return 0, nil, errReplyGone
		} else if err != nil {
			return 0, nil, err
		}
	}
	id, err = q.CreateChatMessage(ctx, sqlcdb.CreateChatMessageParams{
		MemberID:  memberID,
		Body:      draft.body,
		CreatedAt: auth.NowUTC(),
		ReplyTo:   draft.replyTo,
	})
	if err != nil {
		return 0, nil, err
	}
	for _, f := range draft.files {
		if err := q.CreateChatAttachment(ctx, sqlcdb.CreateChatAttachmentParams{
			ID: f.ID, MessageID: id, Name: f.name, Mime: f.Mime,
			Size: f.Size, Width: int64(f.Width), Height: int64(f.Height),
		}); err != nil {
			return 0, nil, err
		}
	}
	mentioned, err = syncMentions(ctx, q, id, memberID, draft.body, draft.replyTo)
	if err != nil {
		return 0, nil, err
	}
	return id, mentioned, tx.Commit()
}

func (s *Server) handleServeChatAttachment(w http.ResponseWriter, r *http.Request) {
	a, err := s.Store.Queries.GetChatAttachment(r.Context(), chi.URLParam(r, "attachmentId"))
	if err != nil {
		writeError(w, http.StatusNotFound, "attachment not found")
		return
	}
	// Pictures and videos open in the browser. Anything else, HTML included, can only be downloaded.
	disposition := "attachment"
	if a.Width > 0 || strings.HasPrefix(a.Mime, "video/") {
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
		s.Uploads.DeleteChatFile(a.ID)
	}
	s.Hub.BroadcastChat("chat_deleted", id)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
