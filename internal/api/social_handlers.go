package api

import (
	"database/sql"
	"net/http"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/go-chi/chi/v5"
)

func (s *Server) handleCreateComment(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	profileID := chi.URLParam(r, "id")
	if _, err := s.Store.Queries.GetProfileByID(r.Context(), profileID); err != nil {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}

	var req struct {
		Body        string `json:"body"`
		IsAnonymous bool   `json:"isAnonymous"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid comment payload")
		return
	}
	req.Body = strings.TrimSpace(req.Body)
	if req.Body == "" || len(req.Body) > 2000 {
		writeError(w, http.StatusBadRequest, "comment must be 1-2000 characters")
		return
	}
	anonInt := int64(0)
	if req.IsAnonymous {
		anonInt = 1
	}
	now := auth.NowUTC()
	c, err := s.Store.Queries.CreateComment(r.Context(), sqlcdb.CreateCommentParams{
		ID:          auth.NewID("cmt"),
		ProfileID:   profileID,
		MemberID:    u.MemberID,
		Body:        req.Body,
		IsAnonymous: anonInt,
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create comment")
		return
	}

	s.Hub.Broadcast("comment_created", profileID)
	writeJSON(w, http.StatusCreated, map[string]any{
		"comment": map[string]any{
			"id":               c.ID,
			"body":             c.Body,
			"moderatedRemoved": false,
			"author":           sanitizeAuthor(u.MemberID, u.DisplayName, u.Username, req.IsAnonymous, u.MemberID),
			"createdAt":        c.CreatedAt,
			"updatedAt":        c.UpdatedAt,
		},
	})
}

func (s *Server) handleUpdateComment(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	commentID := chi.URLParam(r, "commentId")

	existing, err := s.Store.Queries.GetCommentByID(r.Context(), commentID)
	if err != nil {
		writeError(w, http.StatusNotFound, "comment not found")
		return
	}
	if existing.MemberID != u.MemberID {
		writeError(w, http.StatusForbidden, "you can only edit your own comments")
		return
	}

	var req struct {
		Body        string `json:"body"`
		IsAnonymous bool   `json:"isAnonymous"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid comment payload")
		return
	}
	req.Body = strings.TrimSpace(req.Body)
	if req.Body == "" || len(req.Body) > 2000 {
		writeError(w, http.StatusBadRequest, "comment must be 1-2000 characters")
		return
	}
	anonInt := int64(0)
	if req.IsAnonymous {
		anonInt = 1
	}

	updated, err := s.Store.Queries.UpdateComment(r.Context(), sqlcdb.UpdateCommentParams{
		Body:        req.Body,
		IsAnonymous: anonInt,
		UpdatedAt:   auth.NowUTC(),
		ID:          commentID,
		MemberID:    u.MemberID,
	})
	if err != nil {
		writeError(w, http.StatusBadRequest, "could not update comment")
		return
	}

	s.Hub.Broadcast("comment_updated", existing.ProfileID)
	writeJSON(w, http.StatusOK, map[string]any{
		"comment": map[string]any{
			"id":        updated.ID,
			"body":      updated.Body,
			"updatedAt": updated.UpdatedAt,
		},
	})
}

func (s *Server) handleDeleteComment(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	commentID := chi.URLParam(r, "commentId")

	existing, err := s.Store.Queries.GetCommentByID(r.Context(), commentID)
	if err != nil {
		writeError(w, http.StatusNotFound, "comment not found")
		return
	}
	if existing.MemberID != u.MemberID {
		writeError(w, http.StatusForbidden, "you can only delete your own comments")
		return
	}
	if _, err := s.Store.Queries.DeleteCommentByOwner(r.Context(), sqlcdb.DeleteCommentByOwnerParams{
		ID:       commentID,
		MemberID: u.MemberID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete comment")
		return
	}
	s.Hub.Broadcast("comment_deleted", existing.ProfileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleModerateReview(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	reviewID := chi.URLParam(r, "id")
	var req struct {
		Reason string `json:"reason"`
	}
	_ = decodeJSONLoose(r, &req)
	rv, err := s.Store.Queries.GetReviewByID(r.Context(), reviewID)
	if err != nil {
		writeError(w, http.StatusNotFound, "review not found")
		return
	}
	reason := strings.TrimSpace(req.Reason)
	if reason == "" {
		reason = "Removed by moderator"
	}
	if err := s.Store.Queries.ModerateRemoveReview(r.Context(), sqlcdb.ModerateRemoveReviewParams{
		ModeratedReason: reason,
		ModeratedBy:     sql.NullString{String: u.MemberID, Valid: true},
		UpdatedAt:       auth.NowUTC(),
		ID:              reviewID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to moderate review")
		return
	}
	s.Hub.Broadcast("review_moderated", rv.ProfileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleModerateComment(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	commentID := chi.URLParam(r, "id")
	var req struct {
		Reason string `json:"reason"`
	}
	_ = decodeJSONLoose(r, &req)
	c, err := s.Store.Queries.GetCommentByID(r.Context(), commentID)
	if err != nil {
		writeError(w, http.StatusNotFound, "comment not found")
		return
	}
	reason := strings.TrimSpace(req.Reason)
	if reason == "" {
		reason = "Removed by moderator"
	}
	if err := s.Store.Queries.ModerateRemoveComment(r.Context(), sqlcdb.ModerateRemoveCommentParams{
		ModeratedReason: reason,
		ModeratedBy:     sql.NullString{String: u.MemberID, Valid: true},
		UpdatedAt:       auth.NowUTC(),
		ID:              commentID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to moderate comment")
		return
	}
	s.Hub.Broadcast("comment_moderated", c.ProfileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleCreateReport(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		TargetType string `json:"targetType"`
		TargetID   string `json:"targetId"`
		ProfileID  string `json:"profileId"`
		Reason     string `json:"reason"`
		Details    string `json:"details"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid report payload")
		return
	}
	switch req.TargetType {
	case "profile", "review", "comment", "profile_removal":
	default:
		writeError(w, http.StatusBadRequest, "invalid targetType")
		return
	}
	req.TargetID = strings.TrimSpace(req.TargetID)
	req.Reason = strings.TrimSpace(req.Reason)
	if req.TargetID == "" || req.Reason == "" {
		writeError(w, http.StatusBadRequest, "targetId and reason are required")
		return
	}
	pid := sql.NullString{}
	if strings.TrimSpace(req.ProfileID) != "" {
		pid = sql.NullString{String: strings.TrimSpace(req.ProfileID), Valid: true}
	} else if req.TargetType == "profile" || req.TargetType == "profile_removal" {
		pid = sql.NullString{String: req.TargetID, Valid: true}
	}
	rep, err := s.Store.Queries.CreateReport(r.Context(), sqlcdb.CreateReportParams{
		ID:         auth.NewID("rep"),
		ReporterID: u.MemberID,
		TargetType: req.TargetType,
		TargetID:   req.TargetID,
		ProfileID:  pid,
		Reason:     req.Reason,
		Details:    strings.TrimSpace(req.Details),
		CreatedAt:  auth.NowUTC(),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create report")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"report": rep})
}

func (s *Server) handleListReports(w http.ResponseWriter, r *http.Request) {
	rows, err := s.Store.Queries.ListReports(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list reports")
		return
	}
	out := make([]map[string]any, 0, len(rows))
	for _, rp := range rows {
		out = append(out, map[string]any{
			"id":             rp.ID,
			"reporterName":   rp.ReporterName,
			"targetType":     rp.TargetType,
			"targetId":       rp.TargetID,
			"profileId":      rp.ProfileID.String,
			"profileName":    rp.ProfileName,
			"reason":         rp.Reason,
			"details":        rp.Details,
			"status":         rp.Status,
			"resolutionNote": rp.ResolutionNote,
			"resolvedAt":     rp.ResolvedAt.String,
			"createdAt":      rp.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"reports": out})
}

func (s *Server) handleResolveReport(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	id := chi.URLParam(r, "id")
	var req struct {
		Status         string `json:"status"`
		ResolutionNote string `json:"resolutionNote"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid resolve payload")
		return
	}
	if req.Status != "resolved" && req.Status != "dismissed" {
		writeError(w, http.StatusBadRequest, "status must be resolved or dismissed")
		return
	}
	rep, err := s.Store.Queries.ResolveReport(r.Context(), sqlcdb.ResolveReportParams{
		Status:         req.Status,
		ResolutionNote: strings.TrimSpace(req.ResolutionNote),
		ResolvedBy:     sql.NullString{String: u.MemberID, Valid: true},
		ResolvedAt:     sql.NullString{String: auth.NowUTC(), Valid: true},
		ID:             id,
	})
	if err != nil {
		writeError(w, http.StatusNotFound, "report not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"report": rep})
}

// --- Admin Duplicate Profile Merge (Preview + Execute with Conflict Resolution & Self-Rating Recheck) ---

func (s *Server) handleMergePreview(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		SourceProfileID string `json:"sourceProfileId"`
		TargetProfileID string `json:"targetProfileId"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid merge preview payload")
		return
	}
	if req.SourceProfileID == "" || req.TargetProfileID == "" || req.SourceProfileID == req.TargetProfileID {
		writeError(w, http.StatusBadRequest, "choose two distinct profiles to merge")
		return
	}

	source, err := s.Store.Queries.GetProfileByID(r.Context(), req.SourceProfileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "source profile not found")
		return
	}
	target, err := s.Store.Queries.GetProfileByID(r.Context(), req.TargetProfileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "target profile not found")
		return
	}

	srcRatings, _ := s.Store.Queries.ListRatingsForProfile(r.Context(), source.ID)
	tgtRatings, _ := s.Store.Queries.ListRatingsForProfile(r.Context(), target.ID)

	tgtByMember := map[string]sqlcdb.ListRatingsForProfileRow{}
	for _, tr := range tgtRatings {
		tgtByMember[tr.MemberID] = tr
	}

	conflicts := make([]map[string]any, 0)
	nonConflictingMoveCount := 0
	selfRatingRemovedCount := 0

	resultingLinkedMember := target.LinkedMemberID.String
	if resultingLinkedMember == "" && source.LinkedMemberID.Valid {
		resultingLinkedMember = source.LinkedMemberID.String
	}
	linkedMemberConflict := target.LinkedMemberID.Valid && source.LinkedMemberID.Valid && target.LinkedMemberID.String != source.LinkedMemberID.String

	for _, sr := range srcRatings {
		if resultingLinkedMember != "" && sr.MemberID == resultingLinkedMember {
			selfRatingRemovedCount++
			continue
		}
		if tr, dup := tgtByMember[sr.MemberID]; dup {
			anyAnon := sr.IsAnonymous == 1 || tr.IsAnonymous == 1
			author := sanitizeAuthor(sr.MemberID, sr.MemberDisplayName, sr.MemberUsername, anyAnon, u.MemberID)
			conflicts = append(conflicts, map[string]any{
				"conflictKey": auth.HashToken(sr.MemberID + ":" + source.ID + ":" + target.ID),
				"author":      author,
				"sourceRating": map[string]any{
					"looks":      sr.Looks,
					"competence": sr.Competence,
					"real":       sr.RealScore,
					"humble":     sr.Humble,
					"normality":  sr.Normality,
					"updatedAt":  sr.UpdatedAt,
				},
				"targetRating": map[string]any{
					"looks":      tr.Looks,
					"competence": tr.Competence,
					"real":       tr.RealScore,
					"humble":     tr.Humble,
					"normality":  tr.Normality,
					"updatedAt":  tr.UpdatedAt,
				},
			})
		} else {
			nonConflictingMoveCount++
		}
	}

	// Check if target already has a rating from source's linked member (when target wasn't linked)
	if !target.LinkedMemberID.Valid && source.LinkedMemberID.Valid {
		if _, ok := tgtByMember[source.LinkedMemberID.String]; ok {
			selfRatingRemovedCount++
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"source": map[string]any{
			"id":             source.ID,
			"displayName":    source.DisplayName,
			"ratingCount":    source.RatingCount,
			"linkedMemberId": source.LinkedMemberID.String,
		},
		"target": map[string]any{
			"id":             target.ID,
			"displayName":    target.DisplayName,
			"ratingCount":    target.RatingCount,
			"linkedMemberId": target.LinkedMemberID.String,
		},
		"conflicts":               conflicts,
		"nonConflictingMoveCount": nonConflictingMoveCount,
		"linkedMemberConflict":    linkedMemberConflict,
		"selfRatingRemovedCount":  selfRatingRemovedCount,
	})
}

func (s *Server) handleMergeExecute(w http.ResponseWriter, r *http.Request) {
	var req struct {
		SourceProfileID string            `json:"sourceProfileId"`
		TargetProfileID string            `json:"targetProfileId"`
		Resolutions     map[string]string `json:"resolutions"` // conflictKey -> "keep_target" | "keep_source"
		KeepLinkFrom    string            `json:"keepLinkFrom"` // "target" | "source" | "none"
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid merge payload")
		return
	}
	if req.SourceProfileID == "" || req.TargetProfileID == "" || req.SourceProfileID == req.TargetProfileID {
		writeError(w, http.StatusBadRequest, "choose two distinct profiles")
		return
	}

	tx, err := s.Store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "transaction failed")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	source, err := q.GetProfileByID(r.Context(), req.SourceProfileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "source profile not found")
		return
	}
	target, err := q.GetProfileByID(r.Context(), req.TargetProfileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "target profile not found")
		return
	}

	// Determine final linked_member_id
	finalLink := target.LinkedMemberID
	if target.LinkedMemberID.Valid && source.LinkedMemberID.Valid && target.LinkedMemberID.String != source.LinkedMemberID.String {
		switch req.KeepLinkFrom {
		case "target":
			finalLink = target.LinkedMemberID
		case "source":
			finalLink = source.LinkedMemberID
		case "none":
			finalLink = sql.NullString{}
		default:
			writeError(w, http.StatusBadRequest, "both profiles are linked to different members; specify keepLinkFrom (target, source, or none)")
			return
		}
	} else if !target.LinkedMemberID.Valid && source.LinkedMemberID.Valid {
		finalLink = source.LinkedMemberID
	}

	srcRatings, err := q.ListRatingsForProfile(r.Context(), source.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load source ratings")
		return
	}
	tgtRatings, err := q.ListRatingsForProfile(r.Context(), target.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load target ratings")
		return
	}
	tgtByMember := map[string]sqlcdb.ListRatingsForProfileRow{}
	for _, tr := range tgtRatings {
		tgtByMember[tr.MemberID] = tr
	}

	now := auth.NowUTC()

	// Verify all duplicate rating conflicts have explicit resolutions before mutating
	for _, sr := range srcRatings {
		if finalLink.Valid && sr.MemberID == finalLink.String {
			continue
		}
		if _, dup := tgtByMember[sr.MemberID]; dup {
			key := auth.HashToken(sr.MemberID + ":" + source.ID + ":" + target.ID)
			choice := req.Resolutions[key]
			if choice != "keep_target" && choice != "keep_source" {
				writeError(w, http.StatusConflict, "all duplicate rating conflicts must be explicitly resolved (keep_target or keep_source)")
				return
			}
		}
	}

	// Move/resolve ratings (never rewriting score values!)
	for _, sr := range srcRatings {
		if finalLink.Valid && sr.MemberID == finalLink.String {
			// Delete self-rating from source
			_, _ = tx.ExecContext(r.Context(), `DELETE FROM ratings WHERE id = ?`, sr.ID)
			continue
		}
		if tr, dup := tgtByMember[sr.MemberID]; dup {
			key := auth.HashToken(sr.MemberID + ":" + source.ID + ":" + target.ID)
			if req.Resolutions[key] == "keep_source" {
				_, _ = tx.ExecContext(r.Context(), `DELETE FROM ratings WHERE id = ?`, tr.ID)
				_, _ = tx.ExecContext(r.Context(), `UPDATE ratings SET profile_id = ? WHERE id = ?`, target.ID, sr.ID)
				_, _ = tx.ExecContext(r.Context(), `UPDATE reviews SET profile_id = ? WHERE rating_id = ?`, target.ID, sr.ID)
			} else {
				_, _ = tx.ExecContext(r.Context(), `DELETE FROM ratings WHERE id = ?`, sr.ID)
			}
		} else {
			_, _ = tx.ExecContext(r.Context(), `UPDATE ratings SET profile_id = ? WHERE id = ?`, target.ID, sr.ID)
			_, _ = tx.ExecContext(r.Context(), `UPDATE reviews SET profile_id = ? WHERE rating_id = ?`, target.ID, sr.ID)
		}
	}

	// Move score revisions, comments, tags, and non-conflicting tier placements
	_, _ = tx.ExecContext(r.Context(), `UPDATE score_revisions SET profile_id = ? WHERE profile_id = ?`, target.ID, source.ID)
	_, _ = tx.ExecContext(r.Context(), `UPDATE discussion_comments SET profile_id = ? WHERE profile_id = ?`, target.ID, source.ID)
	_, _ = tx.ExecContext(r.Context(), `INSERT OR IGNORE INTO profile_tags (profile_id, tag_id) SELECT ?, tag_id FROM profile_tags WHERE profile_id = ?`, target.ID, source.ID)
	_, _ = tx.ExecContext(r.Context(), `INSERT OR IGNORE INTO tier_placements (member_id, profile_id, tier, position, updated_at) SELECT member_id, ?, tier, position, updated_at FROM tier_placements WHERE profile_id = ?`, target.ID, source.ID)
	_, _ = tx.ExecContext(r.Context(), `DELETE FROM tier_placements WHERE profile_id = ?`, source.ID)

	// Soft-delete source first (releases UNIQUE linked_member_id constraint cleanly)
	if err := q.SoftDeleteProfile(r.Context(), sqlcdb.SoftDeleteProfileParams{
		DeletedAt: sql.NullString{String: now, Valid: true},
		UpdatedAt: now,
		ID:        source.ID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to archive source profile")
		return
	}

	// Apply final link to target & recheck self-rating rule on target
	if err := q.LinkProfileToMember(r.Context(), sqlcdb.LinkProfileToMemberParams{
		LinkedMemberID: finalLink,
		UpdatedAt:      now,
		ID:             target.ID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update linked member")
		return
	}

	removedSelfRating := false
	if finalLink.Valid {
		if existing, err := q.GetRatingByMemberAndProfile(r.Context(), sqlcdb.GetRatingByMemberAndProfileParams{
			MemberID:  finalLink.String,
			ProfileID: target.ID,
		}); err == nil {
			_, _ = q.DeleteRatingByMemberAndProfile(r.Context(), sqlcdb.DeleteRatingByMemberAndProfileParams{
				MemberID:  finalLink.String,
				ProfileID: target.ID,
			})
			_ = q.InsertScoreRevision(r.Context(), sqlcdb.InsertScoreRevisionParams{
				ID:          auth.NewID("rev"),
				RatingID:    existing.ID,
				MemberID:    finalLink.String,
				ProfileID:   target.ID,
				Action:      "delete",
				IsAnonymous: existing.IsAnonymous,
				CreatedAt:   now,
			})
			removedSelfRating = true
		}
	}

	if err := q.RecomputeProfileStats(r.Context(), sqlcdb.RecomputeProfileStatsParams{
		ProfileID: target.ID,
		UpdatedAt: now,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to recompute target stats")
		return
	}

	_ = captureLeaderboardSnapshotsTx(r.Context(), tx, now)

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit merge")
		return
	}

	if source.AvatarPath != "" {
		s.Uploads.Delete(source.AvatarPath)
	}
	s.Hub.Broadcast("profile_merged", target.ID)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":                true,
		"targetProfileId":   target.ID,
		"removedSelfRating": removedSelfRating,
	})
}
