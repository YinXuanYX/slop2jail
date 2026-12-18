package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/go-chi/chi/v5"
)

var strictIntRe = regexp.MustCompile(`^-?[0-9]+$`)

func parseStrictScore(name string, raw json.RawMessage) (int64, error) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" {
		return 0, fmt.Errorf("%s is required (integer 0-100)", name)
	}
	if !strictIntRe.MatchString(trimmed) {
		return 0, fmt.Errorf("%s must be a whole integer between 0 and 100", name)
	}
	v, err := strconv.ParseInt(trimmed, 10, 64)
	if err != nil || v < 0 || v > 100 {
		return 0, fmt.Errorf("%s must be an integer between 0 and 100", name)
	}
	return v, nil
}

func (s *Server) handleUpsertRating(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	profileID := chi.URLParam(r, "id")

	var req struct {
		Looks           json.RawMessage `json:"looks"`
		Competence      json.RawMessage `json:"competence"`
		Real            json.RawMessage `json:"real"`
		Humble          json.RawMessage `json:"humble"`
		Normality       json.RawMessage `json:"normality"`
		Review          *string         `json:"review"`
		IsAnonymous     bool            `json:"isAnonymous"`
		BlindModeUsed   bool            `json:"blindModeUsed"`
		ExpectedVersion *int64          `json:"expectedVersion"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid rating payload")
		return
	}

	looks, err := parseStrictScore("looks", req.Looks)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	competence, err := parseStrictScore("competence", req.Competence)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	realScore, err := parseStrictScore("real", req.Real)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	humble, err := parseStrictScore("humble", req.Humble)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	normality, err := parseStrictScore("normality", req.Normality)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	reviewText := ""
	if req.Review != nil {
		reviewText = strings.TrimSpace(*req.Review)
		if len(reviewText) > 2000 {
			writeError(w, http.StatusBadRequest, "review must be 2000 characters or fewer")
			return
		}
	}

	tx, err := s.Store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to begin transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	profile, err := q.GetProfileByID(r.Context(), profileID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "profile not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load profile")
		return
	}

	// Self-rating block strictly via explicit member link (never inferred from name).
	if profile.LinkedMemberID.Valid && profile.LinkedMemberID.String == u.MemberID {
		writeError(w, http.StatusForbidden, "self-rating is blocked because this profile is linked to your account")
		return
	}

	now := auth.NowUTC()
	anonInt := int64(0)
	if req.IsAnonymous {
		anonInt = 1
	}
	blindInt := int64(0)
	if req.BlindModeUsed {
		blindInt = 1
	}

	existing, err := q.GetRatingByMemberAndProfile(r.Context(), sqlcdb.GetRatingByMemberAndProfileParams{
		MemberID:  u.MemberID,
		ProfileID: profileID,
	})

	var saved sqlcdb.Rating
	action := "create"
	if errors.Is(err, sql.ErrNoRows) {
		if req.ExpectedVersion != nil && *req.ExpectedVersion > 0 {
			writeError(w, http.StatusConflict, "rating was deleted in another session; please reload and save again")
			return
		}
		saved, err = q.InsertRating(r.Context(), sqlcdb.InsertRatingParams{
			ID:            auth.NewID("rat"),
			MemberID:      u.MemberID,
			ProfileID:     profileID,
			Looks:         looks,
			Competence:    competence,
			RealScore:     realScore,
			Humble:        humble,
			Normality:     normality,
			IsAnonymous:   anonInt,
			BlindModeUsed: blindInt,
			CreatedAt:     now,
			UpdatedAt:     now,
		})
		if err != nil {
			writeError(w, http.StatusConflict, "could not save rating (possible duplicate submission)")
			return
		}
	} else if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load existing rating")
		return
	} else {
		action = "update"
		expectedVer := existing.Version
		if req.ExpectedVersion != nil {
			if *req.ExpectedVersion != existing.Version {
				writeJSON(w, http.StatusConflict, map[string]any{
					"error":          "rating was modified elsewhere; reload to review latest version before overwriting",
					"currentVersion": existing.Version,
				})
				return
			}
			expectedVer = *req.ExpectedVersion
		}
		saved, err = q.UpdateRatingWithVersion(r.Context(), sqlcdb.UpdateRatingWithVersionParams{
			Looks:         looks,
			Competence:    competence,
			RealScore:     realScore,
			Humble:        humble,
			Normality:     normality,
			IsAnonymous:   anonInt,
			BlindModeUsed: blindInt,
			UpdatedAt:     now,
			ID:            existing.ID,
			MemberID:      u.MemberID,
			Version:       expectedVer,
		})
		if err != nil {
			writeError(w, http.StatusConflict, "concurrent edit conflict; please retry")
			return
		}
	}

	if err := q.InsertScoreRevision(r.Context(), sqlcdb.InsertScoreRevisionParams{
		ID:          auth.NewID("rev"),
		RatingID:    saved.ID,
		MemberID:    u.MemberID,
		ProfileID:   profileID,
		Action:      action,
		Looks:       sql.NullInt64{Int64: looks, Valid: true},
		Competence:  sql.NullInt64{Int64: competence, Valid: true},
		RealScore:   sql.NullInt64{Int64: realScore, Valid: true},
		Humble:      sql.NullInt64{Int64: humble, Valid: true},
		Normality:   sql.NullInt64{Int64: normality, Valid: true},
		IsAnonymous: anonInt,
		CreatedAt:   now,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to record score revision")
		return
	}

	if req.Review != nil {
		if reviewText == "" {
			if err := q.DeleteReviewByRatingID(r.Context(), saved.ID); err != nil {
				writeError(w, http.StatusInternalServerError, "failed to clear review")
				return
			}
		} else {
			if _, err := q.UpsertReview(r.Context(), sqlcdb.UpsertReviewParams{
				ID:          auth.NewID("rvw"),
				RatingID:    saved.ID,
				MemberID:    u.MemberID,
				ProfileID:   profileID,
				Body:        reviewText,
				IsAnonymous: anonInt,
				CreatedAt:   now,
				UpdatedAt:   now,
			}); err != nil {
				writeError(w, http.StatusInternalServerError, "failed to save review")
				return
			}
		}
	} else if action == "update" {
		// Sync anonymity flag on any existing attached review
		_, _ = tx.ExecContext(r.Context(), `UPDATE reviews SET is_anonymous = ?, updated_at = ? WHERE rating_id = ?`, anonInt, now, saved.ID)
	}

	if err := q.RecomputeProfileStats(r.Context(), sqlcdb.RecomputeProfileStatsParams{
		ProfileID: profileID,
		UpdatedAt: now,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update profile stats")
		return
	}

	if err := captureLeaderboardSnapshotsTx(r.Context(), tx, now); err != nil {
		// Non-fatal snapshot error should not break rating save
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit rating")
		return
	}

	s.Hub.Broadcast("rating_updated", profileID)

	updatedProfile, _ := s.Store.Queries.GetProfileByID(r.Context(), profileID)

	writeJSON(w, http.StatusOK, map[string]any{
		"rating": map[string]any{
			"id":            saved.ID,
			"profileId":     saved.ProfileID,
			"looks":         saved.Looks,
			"competence":    saved.Competence,
			"real":          saved.RealScore,
			"humble":        saved.Humble,
			"normality":     saved.Normality,
			"isAnonymous":   saved.IsAnonymous == 1,
			"blindModeUsed": saved.BlindModeUsed == 1,
			"version":       saved.Version,
			"review":        reviewText,
			"createdAt":     saved.CreatedAt,
			"updatedAt":     saved.UpdatedAt,
		},
		"stats": formatProfileStats(updatedProfile.RatingCount, updatedProfile.LooksAvg, updatedProfile.CompetenceAvg, updatedProfile.RealAvg, updatedProfile.HumbleAvg, updatedProfile.NormalityAvg),
	})
}

func (s *Server) handleDeleteRating(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	profileID := chi.URLParam(r, "id")

	tx, err := s.Store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to begin transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	existing, err := q.GetRatingByMemberAndProfile(r.Context(), sqlcdb.GetRatingByMemberAndProfileParams{
		MemberID:  u.MemberID,
		ProfileID: profileID,
	})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "rating not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to look up rating")
		return
	}

	now := auth.NowUTC()
	if _, err := q.DeleteRatingByMemberAndProfile(r.Context(), sqlcdb.DeleteRatingByMemberAndProfileParams{
		MemberID:  u.MemberID,
		ProfileID: profileID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete rating")
		return
	}

	if err := q.InsertScoreRevision(r.Context(), sqlcdb.InsertScoreRevisionParams{
		ID:          auth.NewID("rev"),
		RatingID:    existing.ID,
		MemberID:    u.MemberID,
		ProfileID:   profileID,
		Action:      "delete",
		IsAnonymous: existing.IsAnonymous,
		CreatedAt:   now,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to record deletion revision")
		return
	}

	if err := q.RecomputeProfileStats(r.Context(), sqlcdb.RecomputeProfileStatsParams{
		ProfileID: profileID,
		UpdatedAt: now,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to recompute stats")
		return
	}

	_ = captureLeaderboardSnapshotsTx(r.Context(), tx, now)

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit deletion")
		return
	}

	s.Hub.Broadcast("rating_deleted", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func formatProfileStats(count int64, looks, comp, realAvg, humble, norm sql.NullFloat64) map[string]any {
	if count == 0 {
		return map[string]any{
			"ratingCount": 0,
			"looks":       nil,
			"competence":  nil,
			"real":        nil,
			"humble":      nil,
			"normality":   nil,
		}
	}
	return map[string]any{
		"ratingCount": count,
		"looks":       nullFloatPtr(looks),
		"competence":  nullFloatPtr(comp),
		"real":        nullFloatPtr(realAvg),
		"humble":      nullFloatPtr(humble),
		"normality":   nullFloatPtr(norm),
	}
}

func nullFloatPtr(f sql.NullFloat64) *float64 {
	if !f.Valid {
		return nil
	}
	v := f.Float64
	return &v
}

// captureLeaderboardSnapshotsTx records top-50 ranks per individual attribute (never overall)
// so rank movement and ranking history stay populated while keeping DB size tiny for Pi.
func captureLeaderboardSnapshotsTx(ctx context.Context, tx *sql.Tx, now string) error {
	attrs := []struct {
		name string
		col  string
	}{
		{"looks", "looks_avg"},
		{"competence", "competence_avg"},
		{"real", "real_avg"},
		{"humble", "humble_avg"},
		{"normality", "normality_avg"},
	}

	for _, a := range attrs {
		rows, err := tx.QueryContext(ctx, fmt.Sprintf(`
			SELECT p.id, ps.%s, ps.rating_count
			FROM profiles p
			JOIN profile_stats ps ON ps.profile_id = p.id
			WHERE p.deleted_at IS NULL AND ps.rating_count > 0 AND ps.%s IS NOT NULL
			ORDER BY ps.%s DESC, ps.rating_count DESC, p.display_name COLLATE NOCASE ASC
			LIMIT 50
		`, a.col, a.col, a.col))
		if err != nil {
			return err
		}
		type item struct {
			id    string
			score float64
			cnt   int64
		}
		var list []item
		for rows.Next() {
			var it item
			if err := rows.Scan(&it.id, &it.score, &it.cnt); err == nil {
				list = append(list, it)
			}
		}
		_ = rows.Close()

		rank := 0
		prevScore := -1.0
		for idx, it := range list {
			if idx == 0 || it.score != prevScore {
				rank = idx + 1
				prevScore = it.score
			}
			_, _ = tx.ExecContext(ctx, `
				INSERT INTO leaderboard_snapshots (id, attribute, profile_id, rank, mean_score, rating_count, captured_at)
				VALUES (?, ?, ?, ?, ?, ?, ?)
			`, auth.NewID("lbs"), a.name, it.id, rank, it.score, it.cnt, now)
		}
	}
	return nil
}
