package auth

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
)

const (
	SessionCookieName = "facet_session"
	CSRFCookieName    = "facet_csrf"
	CSRFHeaderName    = "X-CSRF-Token"
)

type SessionUser struct {
	SessionID   string
	MemberID    string
	Username    string
	DisplayName string
	Role        string
	CSRFToken   string
}

type ctxKey string

const userCtxKey ctxKey = "facet_session_user"

func UserFromContext(ctx context.Context) (*SessionUser, bool) {
	u, ok := ctx.Value(userCtxKey).(*SessionUser)
	return u, ok && u != nil
}

func WithUser(ctx context.Context, u *SessionUser) context.Context {
	return context.WithValue(ctx, userCtxKey, u)
}

func SessionMiddleware(queries *sqlcdb.Queries) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			cookie, err := r.Cookie(SessionCookieName)
			if err == nil && cookie.Value != "" {
				hash := HashToken(cookie.Value)
				row, qerr := queries.GetActiveSessionByTokenHash(r.Context(), sqlcdb.GetActiveSessionByTokenHashParams{
					TokenHash: hash,
					ExpiresAt: NowUTC(),
				})
				if qerr == nil {
					// Throttle session touch writes to once per minute to minimize Raspberry Pi SD wear and lock contention.
					if lastSeen, perr := time.Parse(time.RFC3339Nano, row.LastSeenAt); perr != nil || time.Since(lastSeen) > time.Minute {
						_ = queries.TouchSession(r.Context(), sqlcdb.TouchSessionParams{
							LastSeenAt: NowUTC(),
							ID:         row.ID,
						})
					}
					u := &SessionUser{
						SessionID:   row.ID,
						MemberID:    row.MemberID,
						Username:    row.Username,
						DisplayName: row.DisplayName,
						Role:        row.Role,
						CSRFToken:   row.CsrfToken,
					}
					next.ServeHTTP(w, r.WithContext(WithUser(r.Context(), u)))
					return
				}
				if qerr != sql.ErrNoRows {
					// Keep going unauthenticated if DB transient error isn't auth-specific
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

func RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := UserFromContext(r.Context()); !ok {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"error":"authentication required"}`))
			return
		}
		next.ServeHTTP(w, r)
	})
}

func RequireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u, ok := UserFromContext(r.Context())
		if !ok {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"error":"authentication required"}`))
			return
		}
		if u.Role != "admin" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":"admin permission required"}`))
			return
		}
		next.ServeHTTP(w, r)
	})
}

// RequireCSRF enforces CSRF header verification on mutating requests for authenticated sessions.
func RequireCSRF(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
			next.ServeHTTP(w, r)
			return
		}

		// Sec-Fetch-Site check if present from modern browsers
		if sfs := r.Header.Get("Sec-Fetch-Site"); sfs != "" && sfs != "same-origin" && sfs != "same-site" && sfs != "none" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":"cross-site request blocked"}`))
			return
		}

		u, ok := UserFromContext(r.Context())
		if !ok {
			next.ServeHTTP(w, r)
			return
		}
		got := r.Header.Get(CSRFHeaderName)
		if got == "" || subtle.ConstantTimeCompare([]byte(got), []byte(u.CSRFToken)) != 1 {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":"invalid or missing CSRF token"}`))
			return
		}
		next.ServeHTTP(w, r)
	})
}

func SetSessionCookies(w http.ResponseWriter, sessionToken, csrfToken string, maxAge int, secure bool) {
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookieName,
		Value:    sessionToken,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   secure,
		SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(w, &http.Cookie{
		Name:     CSRFCookieName,
		Value:    csrfToken,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: false,
		Secure:   secure,
		SameSite: http.SameSiteLaxMode,
	})
}

func ClearSessionCookies(w http.ResponseWriter, secure bool) {
	SetSessionCookies(w, "", "", -1, secure)
}

func ClientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		if first, _, ok := strings.Cut(xff, ","); ok {
			return strings.TrimSpace(first)
		}
		return strings.TrimSpace(xff)
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
