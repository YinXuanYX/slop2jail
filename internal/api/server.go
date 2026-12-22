package api

import (
	"encoding/json"
	"io"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/config"
	"github.com/YinXuanYX/slop2jail/internal/db"
	"github.com/YinXuanYX/slop2jail/internal/sse"
	"github.com/YinXuanYX/slop2jail/internal/uploads"
	"github.com/YinXuanYX/slop2jail/web"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

type Server struct {
	Cfg       config.Config
	Store     *db.Store
	Uploads   *uploads.Store
	Hub       *sse.Hub
	LoginLim  *auth.RateLimiter
	InviteLim *auth.RateLimiter
	ChatLim   *auth.RateLimiter
	Router    chi.Router
}

func NewServer(cfg config.Config, store *db.Store, uploadStore *uploads.Store, hub *sse.Hub) *Server {
	s := &Server{
		Cfg:       cfg,
		Store:     store,
		Uploads:   uploadStore,
		Hub:       hub,
		LoginLim:  auth.NewRateLimiter(15, 5*time.Minute),
		InviteLim: auth.NewRateLimiter(10, 10*time.Minute),
		ChatLim:   auth.NewRateLimiter(20, 30*time.Second),
	}
	s.Router = s.buildRouter()
	return s
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.Router.ServeHTTP(w, r)
}

func (s *Server) buildRouter() chi.Router {
	r := chi.NewRouter()
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(securityHeadersMiddleware)
	r.Use(auth.SessionMiddleware(s.Store.Queries))

	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "time": auth.NowUTC()})
	})

	// Public auth & invite inspection routes
	r.Get("/api/auth/me", s.handleMe)
	r.Post("/api/auth/login", s.handleLogin)
	r.Get("/api/invites/{token}", s.handleInspectInvite)
	r.Post("/api/invites/{token}/accept", s.handleAcceptInvite)

	// Authenticated routes
	r.Group(func(r chi.Router) {
		r.Use(auth.RequireAuth)
		r.Use(auth.RequireCSRF)

		r.Post("/api/auth/logout", s.handleLogout)
		r.Put("/api/me/preferences", s.handleUpdatePreferences)
		r.Patch("/api/me", s.handleUpdateMe)
		r.Get("/api/events", s.handleSSE)

		// Categories & Tags
		r.Get("/api/categories", s.handleListCategories)
		r.Post("/api/categories", s.handleCreateCategory)
		r.Get("/api/tags", s.handleListTags)

		// Discovery & Home
		r.Get("/api/home", s.handleHome)
		r.Get("/api/leaderboard", s.handleLeaderboard)
		r.Get("/api/leaderboard/history", s.handleLeaderboardHistory)
		r.Get("/api/versus", s.handleVersus)
		r.Get("/api/random", s.handleRandomDraw)
		r.Get("/api/achievements", s.handleAchievements)

		// Gacha (miHoYo-style pulls, pity, history, collection)
		r.Get("/api/gacha/state", s.handleGachaState)
		r.Post("/api/gacha/pull", s.handleGachaPull)
		r.Get("/api/gacha/history", s.handleGachaHistory)
		r.Get("/api/gacha/collection", s.handleGachaCollection)

		// Shared tier list, edited one card at a time so members never overwrite each other's moves
		r.Get("/api/tiers", s.handleGetTiers)
		r.Put("/api/tiers/{profileId}", s.handlePlaceInTier)
		r.Delete("/api/tiers/{profileId}", s.handleRemoveFromTier)

		// Group chat
		r.Get("/api/chat", s.handleListChat)
		r.Post("/api/chat", s.handleSendChat)
		r.Patch("/api/chat/{messageId}", s.handleEditChat)
		r.Delete("/api/chat/{messageId}", s.handleDeleteChat)
		r.Post("/api/chat/{messageId}/reactions", s.handleReactToChat)
		r.Get("/api/chat/attachments/{attachmentId}", s.handleServeChatAttachment)
		r.Get("/api/chat/members", s.handleListMentionable)
		r.Get("/api/chat/mentions", s.handleUnseenMentions)
		r.Post("/api/chat/{messageId}/seen", s.handleMentionSeen)

		// Profiles
		r.Get("/api/profiles", s.handleListProfiles)
		r.Post("/api/profiles", s.handleCreateProfile)
		r.Get("/api/profiles/similar", s.handleSimilarProfiles)
		r.Get("/api/profiles/{id}", s.handleGetProfile)
		r.Patch("/api/profiles/{id}", s.handleUpdateProfile)
		r.Delete("/api/profiles/{id}", s.handleDeleteProfile)
		r.Post("/api/profiles/{id}/avatar", s.handleUploadAvatar)
		r.Delete("/api/profiles/{id}/avatar", s.handleDeleteAvatar)
		r.Get("/api/profiles/{id}/avatar", s.handleServeAvatar)
		r.Put("/api/profiles/{id}/portrait", s.handlePortrait)
		r.Get("/api/portraits/{version}", s.servePortrait)
		r.Put("/api/profiles/{id}/avatar-style", s.handleUpdateAvatarStyle)
		r.Delete("/api/profiles/{id}/avatar-style", s.handleResetAvatarStyle)

		// Ratings & Attached Reviews
		r.Put("/api/profiles/{id}/rating", s.handleUpsertRating)
		r.Delete("/api/profiles/{id}/rating", s.handleDeleteRating)

		// Discussion Comments
		r.Post("/api/profiles/{id}/comments", s.handleCreateComment)
		r.Patch("/api/comments/{commentId}", s.handleUpdateComment)
		r.Delete("/api/comments/{commentId}", s.handleDeleteComment)

		// Reports & Removal Requests
		r.Post("/api/reports", s.handleCreateReport)

		// Admin-only routes
		r.Group(func(r chi.Router) {
			r.Use(auth.RequireAdmin)

			r.Get("/api/admin/invitations", s.handleListInvitations)
			r.Post("/api/admin/invitations", s.handleCreateInvitation)
			r.Delete("/api/admin/invitations/{id}", s.handleRevokeInvitation)

			r.Get("/api/admin/members", s.handleListMembers)
			r.Patch("/api/admin/members/{id}", s.handleUpdateMember)
			r.Post("/api/admin/members/{id}/revoke-sessions", s.handleRevokeMemberSessions)

			r.Put("/api/admin/profiles/{id}/link", s.handleLinkProfile)
			r.Post("/api/admin/profiles/merge/preview", s.handleMergePreview)
			r.Post("/api/admin/profiles/merge", s.handleMergeExecute)

			r.Get("/api/admin/reports", s.handleListReports)
			r.Patch("/api/admin/reports/{id}", s.handleResolveReport)
			r.Post("/api/admin/reviews/{id}/moderate", s.handleModerateReview)
			r.Post("/api/admin/comments/{id}/moderate", s.handleModerateComment)

			r.Put("/api/admin/settings", s.handleUpdateSettings)
			r.Put("/api/admin/achievements/{key}", s.handleUpdateAchievement)
		})
	})

	// Embedded Vite SPA static files + SPA fallback
	distSub, err := fs.Sub(web.DistFS, "dist")
	if err == nil {
		fileServer := http.FileServer(http.FS(distSub))
		r.Get("/*", func(w http.ResponseWriter, r *http.Request) {
			if strings.HasPrefix(r.URL.Path, "/api/") {
				writeError(w, http.StatusNotFound, "endpoint not found")
				return
			}
			clean := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
			if clean == "" {
				clean = "index.html"
			}
			if f, err := distSub.Open(clean); err == nil {
				_ = f.Close()
				if strings.HasPrefix(clean, "assets/") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				} else if clean == "sw.js" || clean == "manifest.webmanifest" {
					w.Header().Set("Cache-Control", "no-cache")
				}
				fileServer.ServeHTTP(w, r)
				return
			}
			// SPA fallback to index.html
			idx, err := fs.ReadFile(distSub, "index.html")
			if err != nil {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-cache")
			_, _ = w.Write(idx)
		})
	}

	return r
}

func securityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "same-origin")
		w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return err
	}
	return nil
}

func decodeJSONLoose(r *http.Request, dst any) error {
	dec := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	return dec.Decode(dst)
}

type AuthorView struct {
	DisplayName string `json:"displayName"`
	Username    string `json:"username,omitempty"`
	IsAnonymous bool   `json:"isAnonymous"`
	IsMine      bool   `json:"isMine"`
}

// sanitizeAuthor guarantees anonymous authors NEVER leak member IDs, usernames, or names.
func sanitizeAuthor(memberID, displayName, username string, isAnonymous bool, viewerID string) AuthorView {
	isMine := memberID == viewerID
	if isAnonymous {
		return AuthorView{
			DisplayName: "Anonymous",
			IsAnonymous: true,
			IsMine:      isMine,
		}
	}
	return AuthorView{
		DisplayName: displayName,
		Username:    username,
		IsAnonymous: false,
		IsMine:      isMine,
	}
}
