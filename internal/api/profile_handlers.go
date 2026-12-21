package api

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/badges"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/go-chi/chi/v5"
)

func (s *Server) handleListCategories(w http.ResponseWriter, r *http.Request) {
	cats, err := s.Store.Queries.ListCategories(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load categories")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"categories": cats})
}

func (s *Server) handleCreateCategory(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name  string `json:"name"`
		Color string `json:"color"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid category payload")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" || len(req.Name) > 40 {
		writeError(w, http.StatusBadRequest, "category name must be 1-40 characters")
		return
	}
	if req.Color == "" {
		req.Color = "#B29AFF"
	}
	if !hexColorRe.MatchString(req.Color) {
		writeError(w, http.StatusBadRequest, "invalid hex color")
		return
	}
	if existing, err := s.Store.Queries.GetCategoryByName(r.Context(), req.Name); err == nil {
		writeJSON(w, http.StatusOK, map[string]any{"category": existing})
		return
	}
	cat, err := s.Store.Queries.CreateCategory(r.Context(), sqlcdb.CreateCategoryParams{
		ID:        auth.NewID("cat"),
		Name:      req.Name,
		Color:     req.Color,
		CreatedAt: auth.NowUTC(),
	})
	if err != nil {
		writeError(w, http.StatusConflict, "category could not be created")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"category": cat})
}

func (s *Server) handleListTags(w http.ResponseWriter, r *http.Request) {
	tags, err := s.Store.Queries.ListTags(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list tags")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"tags": tags})
}

func (s *Server) handleSimilarProfiles(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if q == "" {
		writeJSON(w, http.StatusOK, map[string]any{"matches": []any{}})
		return
	}
	pattern := "%" + q + "%"
	rows, err := s.Store.Queries.SearchSimilarProfiles(r.Context(), pattern)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to search similar profiles")
		return
	}
	out := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		out = append(out, map[string]any{
			"id":           row.ID,
			"displayName":  row.DisplayName,
			"nickname":     row.Nickname,
			"gender":       row.Gender,
			"categoryName": row.CategoryName,
			"avatarSeed":   row.AvatarSeed,
			"hasAvatar":    row.AvatarPath != "",
			"ratingCount":  row.RatingCount,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"matches": out})
}

func validProfileGender(gender string) bool {
	switch gender {
	case "unspecified", "male", "female", "nonbinary", "other":
		return true
	default:
		return false
	}
}

func (s *Server) handleListProfiles(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	qp := r.URL.Query()

	page := parseIntDefault(qp.Get("page"), 1, 1, 10000)
	pageSize := parseIntDefault(qp.Get("pageSize"), 24, 1, 60)
	search := strings.TrimSpace(qp.Get("q"))
	categoryID := strings.TrimSpace(qp.Get("categoryId"))
	gender := strings.TrimSpace(qp.Get("gender"))
	ratedFilter := strings.TrimSpace(qp.Get("rated")) // all, rated, unrated
	scoreAttr := strings.TrimSpace(qp.Get("scoreAttr"))
	minScoreStr := strings.TrimSpace(qp.Get("minScore"))
	maxScoreStr := strings.TrimSpace(qp.Get("maxScore"))
	sortBy := strings.TrimSpace(qp.Get("sort"))
	sortDir := strings.ToLower(strings.TrimSpace(qp.Get("dir")))

	var where []string
	var args []any

	where = append(where, "p.deleted_at IS NULL")

	if search != "" {
		pat := "%" + search + "%"
		where = append(where, `(
			p.display_name LIKE ? COLLATE NOCASE
			OR p.nickname LIKE ? COLLATE NOCASE
			OR p.description LIKE ? COLLATE NOCASE
			OR EXISTS (
				SELECT 1 FROM profile_tags pt JOIN tags t ON t.id = pt.tag_id
				WHERE pt.profile_id = p.id AND t.name LIKE ? COLLATE NOCASE
			)
		)`)
		args = append(args, pat, pat, pat, pat)
	}

	if categoryID != "" {
		where = append(where, "p.category_id = ?")
		args = append(args, categoryID)
	}

	if gender != "" && gender != "all" {
		if !validProfileGender(gender) {
			writeError(w, http.StatusBadRequest, "invalid gender filter")
			return
		}
		where = append(where, "p.gender = ?")
		args = append(args, gender)
	}

	switch ratedFilter {
	case "rated":
		where = append(where, "mr.id IS NOT NULL")
	case "unrated":
		where = append(where, "mr.id IS NULL AND (p.linked_member_id IS NULL OR p.linked_member_id != ?)")
		args = append(args, u.MemberID)
	case "group_rated":
		where = append(where, "COALESCE(ps.rating_count, 0) > 0")
	case "group_unrated":
		where = append(where, "COALESCE(ps.rating_count, 0) = 0")
	}

	if attrCol, ok := attributeStatsCol(scoreAttr); ok {
		if minScoreStr != "" {
			if v, err := strconv.ParseFloat(minScoreStr, 64); err == nil {
				where = append(where, fmt.Sprintf("ps.%s IS NOT NULL AND ps.%s >= ?", attrCol, attrCol))
				args = append(args, v)
			}
		}
		if maxScoreStr != "" {
			if v, err := strconv.ParseFloat(maxScoreStr, 64); err == nil {
				where = append(where, fmt.Sprintf("ps.%s IS NOT NULL AND ps.%s <= ?", attrCol, attrCol))
				args = append(args, v)
			}
		}
	}

	whereSQL := strings.Join(where, " AND ")

	// Count total matching rows
	countArgs := append([]any{u.MemberID}, args...)
	var total int64
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*)
		FROM profiles p
		LEFT JOIN profile_stats ps ON ps.profile_id = p.id
		LEFT JOIN ratings mr ON mr.profile_id = p.id AND mr.member_id = ?
		WHERE %s
	`, whereSQL)
	if err := s.Store.DB.QueryRowContext(r.Context(), countQuery, countArgs...).Scan(&total); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to count profiles")
		return
	}

	dirSQL := "DESC"
	if sortDir == "asc" {
		dirSQL = "ASC"
	}
	orderSQL := "p.created_at DESC"
	switch sortBy {
	case "name":
		if sortDir == "" {
			dirSQL = "ASC"
		}
		orderSQL = "p.display_name COLLATE NOCASE " + dirSQL
	case "rating_count":
		orderSQL = fmt.Sprintf("COALESCE(ps.rating_count, 0) %s, p.display_name COLLATE NOCASE ASC", dirSQL)
	case "looks", "competence", "real", "humble", "normality":
		col, _ := attributeStatsCol(sortBy)
		// Always keep unrated profiles at the end when sorting by attribute score
		orderSQL = fmt.Sprintf("CASE WHEN ps.%s IS NULL THEN 1 ELSE 0 END ASC, ps.%s %s, COALESCE(ps.rating_count, 0) DESC, p.display_name COLLATE NOCASE ASC", col, col, dirSQL)
	default:
		orderSQL = "p.created_at " + dirSQL
	}

	offset := (page - 1) * pageSize
	listQuery := fmt.Sprintf(`
		SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(p.category_id, ''),
		       COALESCE(c.name, ''), COALESCE(c.color, '#B29AFF'),
		       p.description, p.avatar_seed, p.avatar_path,
		       COALESCE(p.linked_member_id, ''), p.created_by, p.created_at, p.updated_at,
		       COALESCE(ps.rating_count, 0), ps.looks_avg, ps.competence_avg, ps.real_avg, ps.humble_avg, ps.normality_avg,
		       mr.id, mr.looks, mr.competence, mr.real_score, mr.humble, mr.normality
		FROM profiles p
		LEFT JOIN categories c ON c.id = p.category_id
		LEFT JOIN profile_stats ps ON ps.profile_id = p.id
		LEFT JOIN ratings mr ON mr.profile_id = p.id AND mr.member_id = ?
		WHERE %s
		ORDER BY %s
		LIMIT ? OFFSET ?
	`, whereSQL, orderSQL)

	listArgs := append([]any{u.MemberID}, args...)
	listArgs = append(listArgs, pageSize, offset)

	rows, err := s.Store.DB.QueryContext(r.Context(), listQuery, listArgs...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load profiles")
		return
	}
	defer rows.Close()

	profiles := make([]map[string]any, 0, pageSize)
	profileIDs := make([]string, 0, pageSize)

	for rows.Next() {
		var (
			id, displayName, nickname, gender, catID, catName, catColor, desc, avatarSeed, avatarPath, linkedMemID, createdBy, createdAt, updatedAt string
			ratingCount                                                                                                                      int64
			looksAvg, compAvg, realAvg, humbleAvg, normAvg                                                                                   sql.NullFloat64
			myRatID                                                                                                                          sql.NullString
			myLooks, myComp, myReal, myHumble, myNorm                                                                                        sql.NullInt64
		)
		if err := rows.Scan(
			&id, &displayName, &nickname, &gender, &catID, &catName, &catColor,
			&desc, &avatarSeed, &avatarPath, &linkedMemID, &createdBy, &createdAt, &updatedAt,
			&ratingCount, &looksAvg, &compAvg, &realAvg, &humbleAvg, &normAvg,
			&myRatID, &myLooks, &myComp, &myReal, &myHumble, &myNorm,
		); err != nil {
			continue
		}
		var myRating any = nil
		if myRatID.Valid {
			myRating = map[string]any{
				"id":         myRatID.String,
				"looks":      myLooks.Int64,
				"competence": myComp.Int64,
				"real":       myReal.Int64,
				"humble":     myHumble.Int64,
				"normality":  myNorm.Int64,
			}
		}
		profileIDs = append(profileIDs, id)
		profiles = append(profiles, map[string]any{
			"id":             id,
			"displayName":    displayName,
			"nickname":       nickname,
			"gender":         gender,
			"categoryId":     catID,
			"categoryName":   catName,
			"categoryColor":  catColor,
			"description":    desc,
			"avatarSeed":     avatarSeed,
			"hasAvatar":      avatarPath != "",
			"avatarUrl":      avatarURL(id, avatarPath),
			"isSelfLinked":   linkedMemID != "" && linkedMemID == u.MemberID,
			"linkedMemberId": linkedMemID,
			"createdBy":      createdBy,
			"createdAt":      createdAt,
			"updatedAt":      updatedAt,
			"stats":          formatProfileStats(ratingCount, looksAvg, compAvg, realAvg, humbleAvg, normAvg),
			"myRating":       myRating,
			"tags":           []string{},
		})
	}

	// Batch load tags for returned page (single query, avoids N+1!)
	if len(profileIDs) > 0 {
		tagMap := s.loadTagsForProfileIDs(r, profileIDs)
		for _, p := range profiles {
			id := p["id"].(string)
			if tags, ok := tagMap[id]; ok {
				p["tags"] = tags
			}
		}
	}

	totalPages := (total + int64(pageSize) - 1) / int64(pageSize)
	if totalPages < 1 {
		totalPages = 1
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"profiles":   profiles,
		"page":       page,
		"pageSize":   pageSize,
		"total":      total,
		"totalPages": totalPages,
	})
}

func (s *Server) handleCreateProfile(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		DisplayName string   `json:"displayName"`
		Nickname    string   `json:"nickname"`
		Gender      string   `json:"gender"`
		CategoryID  string   `json:"categoryId"`
		Description string   `json:"description"`
		Tags        []string `json:"tags"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid profile payload")
		return
	}
	req.DisplayName = strings.TrimSpace(req.DisplayName)
	if req.DisplayName == "" || len(req.DisplayName) > 80 {
		writeError(w, http.StatusBadRequest, "display name is required (1-80 characters)")
		return
	}
	if req.Gender == "" {
		req.Gender = "unspecified"
	}
	if !validProfileGender(req.Gender) {
		writeError(w, http.StatusBadRequest, "invalid gender")
		return
	}
	req.Nickname = strings.TrimSpace(req.Nickname)
	req.Description = strings.TrimSpace(req.Description)
	if len(req.Nickname) > 60 || len(req.Description) > 1000 {
		writeError(w, http.StatusBadRequest, "nickname or description exceeds length limit")
		return
	}

	tx, err := s.Store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	now := auth.NowUTC()
	id := auth.NewID("prf")
	catNull := sql.NullString{}
	if strings.TrimSpace(req.CategoryID) != "" {
		catNull = sql.NullString{String: strings.TrimSpace(req.CategoryID), Valid: true}
	}

	prof, err := q.CreateProfile(r.Context(), sqlcdb.CreateProfileParams{
		ID:                        id,
		DisplayName:               req.DisplayName,
		Nickname:                  req.Nickname,
		Gender:                    req.Gender,
		CategoryID:                catNull,
		Description:               req.Description,
		AvatarSeed:                auth.NewID("seed"),
		AvatarPath:                "",
		AvatarPermissionConfirmed: 0,
		LinkedMemberID:            sql.NullString{},
		CreatedBy:                 u.MemberID,
		CreatedAt:                 now,
		UpdatedAt:                 now,
	})
	if err != nil {
		writeError(w, http.StatusBadRequest, "could not create profile; verify category exists")
		return
	}

	if err := q.InitProfileStats(r.Context(), sqlcdb.InitProfileStatsParams{
		ProfileID: id,
		UpdatedAt: now,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to initialize stats")
		return
	}

	savedTags := saveProfileTagsTx(r, q, id, req.Tags, now)

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit profile")
		return
	}

	s.Hub.Broadcast("profile_created", prof.ID)

	writeJSON(w, http.StatusCreated, map[string]any{
		"profile": map[string]any{
			"id":          prof.ID,
			"displayName": prof.DisplayName,
			"nickname":    prof.Nickname,
			"gender":      prof.Gender,
			"categoryId":  prof.CategoryID.String,
			"description": prof.Description,
			"avatarSeed":  prof.AvatarSeed,
			"hasAvatar":   false,
			"tags":        savedTags,
			"createdBy":   prof.CreatedBy,
			"createdAt":   prof.CreatedAt,
			"stats":       formatProfileStats(0, sql.NullFloat64{}, sql.NullFloat64{}, sql.NullFloat64{}, sql.NullFloat64{}, sql.NullFloat64{}),
		},
	})
}

func (s *Server) handleGetProfile(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	profileID := chi.URLParam(r, "id")
	blindMode := r.URL.Query().Get("blind") == "true" || r.URL.Query().Get("blind") == "1"

	prof, err := s.Store.Queries.GetProfileByID(r.Context(), profileID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "profile not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load profile")
		return
	}

	tagRows, _ := s.Store.Queries.ListProfileTags(r.Context(), profileID)
	tags := make([]string, 0, len(tagRows))
	for _, t := range tagRows {
		tags = append(tags, t.Name)
	}

	var myRating any = nil
	if mr, err := s.Store.Queries.GetRatingByMemberAndProfile(r.Context(), sqlcdb.GetRatingByMemberAndProfileParams{
		MemberID:  u.MemberID,
		ProfileID: profileID,
	}); err == nil {
		var myReviewBody string
		_ = s.Store.DB.QueryRowContext(r.Context(), `SELECT body FROM reviews WHERE rating_id = ?`, mr.ID).Scan(&myReviewBody)
		myRating = map[string]any{
			"id":            mr.ID,
			"looks":         mr.Looks,
			"competence":    mr.Competence,
			"real":          mr.RealScore,
			"humble":        mr.Humble,
			"normality":     mr.Normality,
			"isAnonymous":   mr.IsAnonymous == 1,
			"blindModeUsed": mr.BlindModeUsed == 1,
			"version":       mr.Version,
			"review":        myReviewBody,
			"createdAt":     mr.CreatedAt,
			"updatedAt":     mr.UpdatedAt,
		}
	}

	isSelfLinked := prof.LinkedMemberID.Valid && prof.LinkedMemberID.String == u.MemberID
	canEdit := prof.CreatedBy == u.MemberID || u.Role == "admin"

	resp := map[string]any{
		"profile": map[string]any{
			"id":             prof.ID,
			"displayName":    prof.DisplayName,
			"nickname":       prof.Nickname,
			"gender":         prof.Gender,
			"categoryId":     prof.CategoryID.String,
			"categoryName":   prof.CategoryName,
			"categoryColor":  prof.CategoryColor,
			"description":    prof.Description,
			"avatarSeed":     prof.AvatarSeed,
			"hasAvatar":      prof.AvatarPath != "",
			"avatarUrl":      avatarURL(prof.ID, prof.AvatarPath),
			"linkedMemberId": prof.LinkedMemberID.String,
			"isSelfLinked":   isSelfLinked,
			"createdBy":      prof.CreatedBy,
			"creatorName":    prof.CreatorName,
			"canEdit":        canEdit,
			"tags":           tags,
			"createdAt":      prof.CreatedAt,
			"updatedAt":      prof.UpdatedAt,
		},
		"myRating":               myRating,
		"blindModeActive":        blindMode,
		"overallFormulaStatus":   "undecided",
		"selfLinkAliasNote":      "Self-rating is blocked only when an admin explicitly links a profile to an account. Unlinked aliases cannot be detected reliably by name.",
		"anonymityPrivacyNotice": "Anonymous hides your identity from other members. Database operators can still inspect records, and friends in a small group may infer authorship.",
	}

	if blindMode {
		// Strictly withhold group results, reviews, comments, and history during Blind Mode.
		resp["stats"] = nil
		resp["distributions"] = nil
		resp["extremes"] = nil
		resp["history"] = []any{}
		resp["reviews"] = []any{}
		resp["comments"] = []any{}
		resp["badges"] = []any{}
		writeJSON(w, http.StatusOK, resp)
		return
	}

	resp["stats"] = formatProfileStats(prof.RatingCount, prof.LooksAvg, prof.CompetenceAvg, prof.RealAvg, prof.HumbleAvg, prof.NormalityAvg)

	// Distributions + Extremes
	allRatings, _ := s.Store.Queries.ListRatingsForProfile(r.Context(), profileID)
	resp["distributions"] = buildDistributions(allRatings)
	resp["extremes"] = computeExtremes(prof.RatingCount, prof.LooksAvg, prof.CompetenceAvg, prof.RealAvg, prof.HumbleAvg, prof.NormalityAvg)

	// Score history timeline (group running means over time from score_revisions, privacy-safe!)
	revisions, _ := s.Store.Queries.ListScoreRevisionsForProfile(r.Context(), profileID)
	resp["history"] = buildHistorySeries(revisions)

	// Reviews (strictly scrubbed for anonymity!)
	revRows, _ := s.Store.Queries.ListReviewsForProfile(r.Context(), profileID)
	reviews := make([]map[string]any, 0, len(revRows))
	for _, rv := range revRows {
		body := rv.Body
		if rv.ModeratedRemoved == 1 {
			body = "[Removed by admin]"
		}
		reviews = append(reviews, map[string]any{
			"id":               rv.ID,
			"ratingId":         rv.RatingID,
			"body":             body,
			"moderatedRemoved": rv.ModeratedRemoved == 1,
			"moderatedReason":  rv.ModeratedReason,
			"author":           sanitizeAuthor(rv.MemberID, rv.MemberDisplayName, rv.MemberUsername, rv.IsAnonymous == 1, u.MemberID),
			"scores": map[string]int64{
				"looks":      rv.Looks,
				"competence": rv.Competence,
				"real":       rv.RealScore,
				"humble":     rv.Humble,
				"normality":  rv.Normality,
			},
			"createdAt": rv.CreatedAt,
			"updatedAt": rv.UpdatedAt,
		})
	}
	resp["reviews"] = reviews

	// Discussion comments (separate thread, strictly scrubbed!)
	commentRows, _ := s.Store.Queries.ListCommentsForProfile(r.Context(), profileID)
	comments := make([]map[string]any, 0, len(commentRows))
	for _, c := range commentRows {
		body := c.Body
		if c.ModeratedRemoved == 1 {
			body = "[Removed by admin]"
		}
		comments = append(comments, map[string]any{
			"id":               c.ID,
			"body":             body,
			"moderatedRemoved": c.ModeratedRemoved == 1,
			"moderatedReason":  c.ModeratedReason,
			"author":           sanitizeAuthor(c.MemberID, c.MemberDisplayName, c.MemberUsername, c.IsAnonymous == 1, u.MemberID),
			"createdAt":        c.CreatedAt,
			"updatedAt":        c.UpdatedAt,
		})
	}
	resp["comments"] = comments

	// Positive Profile Badges
	profileBadges, _ := badges.EvaluateProfileBadges(r.Context(), s.Store.DB, s.Store.Queries, profileID, s.trendWindowDays(r))
	resp["badges"] = profileBadges

	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) handleUpdateProfile(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	profileID := chi.URLParam(r, "id")

	prof, err := s.Store.Queries.GetProfileByID(r.Context(), profileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}
	if prof.CreatedBy != u.MemberID && u.Role != "admin" {
		writeError(w, http.StatusForbidden, "only the profile creator or an admin can edit this profile")
		return
	}

	var req struct {
		DisplayName string    `json:"displayName"`
		Nickname    string    `json:"nickname"`
		Gender      *string   `json:"gender"`
		CategoryID  string    `json:"categoryId"`
		Description string    `json:"description"`
		Tags        *[]string `json:"tags"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid profile update payload")
		return
	}
	req.DisplayName = strings.TrimSpace(req.DisplayName)
	if req.DisplayName == "" || len(req.DisplayName) > 80 {
		writeError(w, http.StatusBadRequest, "display name must be 1-80 characters")
		return
	}

	tx, err := s.Store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "transaction failed")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	now := auth.NowUTC()
	catNull := sql.NullString{}
	if strings.TrimSpace(req.CategoryID) != "" {
		catNull = sql.NullString{String: strings.TrimSpace(req.CategoryID), Valid: true}
	}

	gender := sql.NullString{}
	if req.Gender != nil {
		if !validProfileGender(*req.Gender) {
			writeError(w, http.StatusBadRequest, "invalid gender")
			return
		}
		gender = sql.NullString{String: *req.Gender, Valid: true}
	}

	if _, err := q.UpdateProfile(r.Context(), sqlcdb.UpdateProfileParams{
		DisplayName: req.DisplayName,
		Nickname:    strings.TrimSpace(req.Nickname),
		Gender:      gender,
		CategoryID:  catNull,
		Description: strings.TrimSpace(req.Description),
		UpdatedAt:   now,
		ID:          profileID,
	}); err != nil {
		writeError(w, http.StatusBadRequest, "failed to update profile")
		return
	}

	if req.Tags != nil {
		_ = q.ClearProfileTags(r.Context(), profileID)
		saveProfileTagsTx(r, q, profileID, *req.Tags, now)
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit profile update")
		return
	}

	s.Hub.Broadcast("profile_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleDeleteProfile(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	if u.Role != "admin" {
		writeError(w, http.StatusForbidden, "only admins can delete profiles; submit a removal request instead")
		return
	}
	profileID := chi.URLParam(r, "id")
	prof, err := s.Store.Queries.GetProfileByID(r.Context(), profileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}
	now := auth.NowUTC()
	if err := s.Store.Queries.SoftDeleteProfile(r.Context(), sqlcdb.SoftDeleteProfileParams{
		DeletedAt: sql.NullString{String: now, Valid: true},
		UpdatedAt: now,
		ID:        profileID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to delete profile")
		return
	}
	if prof.AvatarPath != "" {
		s.Uploads.Delete(prof.AvatarPath)
	}
	s.Hub.Broadcast("profile_deleted", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleUploadAvatar(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	profileID := chi.URLParam(r, "id")

	prof, err := s.Store.Queries.GetProfileByID(r.Context(), profileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}
	if prof.CreatedBy != u.MemberID && u.Role != "admin" {
		writeError(w, http.StatusForbidden, "only the profile creator or an admin can upload a photo")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, s.Cfg.MaxUploadSize+64*1024)
	if err := r.ParseMultipartForm(s.Cfg.MaxUploadSize); err != nil {
		writeError(w, http.StatusBadRequest, "upload too large or malformed multipart form")
		return
	}
	if r.FormValue("permissionConfirmed") != "true" {
		writeError(w, http.StatusBadRequest, "please confirm you have permission to upload an identifiable photo")
		return
	}
	file, _, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "missing image file")
		return
	}
	defer file.Close()

	filename, err := s.Uploads.SaveAvatar(file)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := s.Store.Queries.UpdateProfileAvatar(r.Context(), sqlcdb.UpdateProfileAvatarParams{
		AvatarPath:                filename,
		AvatarPermissionConfirmed: 1,
		UpdatedAt:                 auth.NowUTC(),
		ID:                        profileID,
	}); err != nil {
		s.Uploads.Delete(filename)
		writeError(w, http.StatusInternalServerError, "failed to save avatar reference")
		return
	}

	if prof.AvatarPath != "" {
		s.Uploads.Delete(prof.AvatarPath)
	}
	s.Hub.Broadcast("profile_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{
		"avatarUrl": avatarURL(profileID, filename),
		"hasAvatar": true,
	})
}

func (s *Server) handleDeleteAvatar(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	profileID := chi.URLParam(r, "id")
	prof, err := s.Store.Queries.GetProfileByID(r.Context(), profileID)
	if err != nil {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}
	if prof.CreatedBy != u.MemberID && u.Role != "admin" {
		writeError(w, http.StatusForbidden, "only the profile creator or an admin can remove the photo")
		return
	}
	if err := s.Store.Queries.UpdateProfileAvatar(r.Context(), sqlcdb.UpdateProfileAvatarParams{
		AvatarPath:                "",
		AvatarPermissionConfirmed: 0,
		UpdatedAt:                 auth.NowUTC(),
		ID:                        profileID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to remove avatar")
		return
	}
	if prof.AvatarPath != "" {
		s.Uploads.Delete(prof.AvatarPath)
	}
	s.Hub.Broadcast("profile_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleServeAvatar(w http.ResponseWriter, r *http.Request) {
	profileID := chi.URLParam(r, "id")
	prof, err := s.Store.Queries.GetProfileByID(r.Context(), profileID)
	if err != nil || prof.AvatarPath == "" {
		http.NotFound(w, r)
		return
	}
	fullPath, ct, err := s.Uploads.Open(prof.AvatarPath)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "private, max-age=300")
	http.ServeFile(w, r, fullPath)
}

func (s *Server) handleLinkProfile(w http.ResponseWriter, r *http.Request) {
	profileID := chi.URLParam(r, "id")
	var req struct {
		MemberID *string `json:"memberId"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid link payload")
		return
	}

	tx, err := s.Store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "transaction failed")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	if _, err := q.GetProfileByID(r.Context(), profileID); err != nil {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}

	now := auth.NowUTC()
	var removedSelfRating bool
	if req.MemberID == nil || strings.TrimSpace(*req.MemberID) == "" {
		if err := q.LinkProfileToMember(r.Context(), sqlcdb.LinkProfileToMemberParams{
			LinkedMemberID: sql.NullString{},
			UpdatedAt:      now,
			ID:             profileID,
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to unlink profile")
			return
		}
	} else {
		mid := strings.TrimSpace(*req.MemberID)
		if _, err := q.GetMemberByID(r.Context(), mid); err != nil {
			writeError(w, http.StatusNotFound, "member not found")
			return
		}
		// Unlink any previous profile linked to this member first
		_ = q.UnlinkMemberProfiles(r.Context(), sqlcdb.UnlinkMemberProfilesParams{
			UpdatedAt:      now,
			LinkedMemberID: sql.NullString{String: mid, Valid: true},
		})
		if err := q.LinkProfileToMember(r.Context(), sqlcdb.LinkProfileToMemberParams{
			LinkedMemberID: sql.NullString{String: mid, Valid: true},
			UpdatedAt:      now,
			ID:             profileID,
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to link profile")
			return
		}
		// Enforce self-rating rule: remove any existing rating by this member on their now-linked profile
		if existing, err := q.GetRatingByMemberAndProfile(r.Context(), sqlcdb.GetRatingByMemberAndProfileParams{
			MemberID:  mid,
			ProfileID: profileID,
		}); err == nil {
			_, _ = q.DeleteRatingByMemberAndProfile(r.Context(), sqlcdb.DeleteRatingByMemberAndProfileParams{
				MemberID:  mid,
				ProfileID: profileID,
			})
			_ = q.InsertScoreRevision(r.Context(), sqlcdb.InsertScoreRevisionParams{
				ID:          auth.NewID("rev"),
				RatingID:    existing.ID,
				MemberID:    mid,
				ProfileID:   profileID,
				Action:      "delete",
				IsAnonymous: existing.IsAnonymous,
				CreatedAt:   now,
			})
			_ = q.RecomputeProfileStats(r.Context(), sqlcdb.RecomputeProfileStatsParams{
				ProfileID: profileID,
				UpdatedAt: now,
			})
			removedSelfRating = true
		}
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit member link")
		return
	}
	s.Hub.Broadcast("profile_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":                true,
		"removedSelfRating": removedSelfRating,
	})
}

// --- Helpers ---

func avatarURL(profileID, avatarPath string) string {
	if avatarPath == "" {
		return ""
	}
	return "/api/profiles/" + profileID + "/avatar?v=" + avatarPath
}

func attributeStatsCol(attr string) (string, bool) {
	switch attr {
	case "looks":
		return "looks_avg", true
	case "competence":
		return "competence_avg", true
	case "real":
		return "real_avg", true
	case "humble":
		return "humble_avg", true
	case "normality":
		return "normality_avg", true
	default:
		return "", false
	}
}

func parseIntDefault(raw string, def, minVal, maxVal int) int {
	if raw == "" {
		return def
	}
	n, err := strconv.Atoi(raw)
	if err != nil {
		return def
	}
	if n < minVal {
		return minVal
	}
	if n > maxVal {
		return maxVal
	}
	return n
}

func saveProfileTagsTx(r *http.Request, q *sqlcdb.Queries, profileID string, rawTags []string, now string) []string {
	seen := map[string]struct{}{}
	saved := make([]string, 0, len(rawTags))
	for _, raw := range rawTags {
		t := strings.TrimSpace(raw)
		if t == "" || len(t) > 30 {
			continue
		}
		key := strings.ToLower(t)
		if _, dup := seen[key]; dup {
			continue
		}
		seen[key] = struct{}{}
		tag, err := q.GetOrCreateTag(r.Context(), sqlcdb.GetOrCreateTagParams{
			ID:        auth.NewID("tag"),
			Name:      t,
			CreatedAt: now,
		})
		if err == nil {
			_ = q.AddProfileTag(r.Context(), sqlcdb.AddProfileTagParams{
				ProfileID: profileID,
				TagID:     tag.ID,
			})
			saved = append(saved, tag.Name)
		}
		if len(saved) >= 12 {
			break
		}
	}
	return saved
}

func (s *Server) loadTagsForProfileIDs(r *http.Request, ids []string) map[string][]string {
	out := make(map[string][]string, len(ids))
	placeholders := make([]string, len(ids))
	args := make([]any, len(ids))
	for i, id := range ids {
		placeholders[i] = "?"
		args[i] = id
	}
	rows, err := s.Store.DB.QueryContext(r.Context(), fmt.Sprintf(`
		SELECT pt.profile_id, t.name
		FROM profile_tags pt
		JOIN tags t ON t.id = pt.tag_id
		WHERE pt.profile_id IN (%s)
		ORDER BY t.name COLLATE NOCASE ASC
	`, strings.Join(placeholders, ",")), args...)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var pid, tname string
		if err := rows.Scan(&pid, &tname); err == nil {
			out[pid] = append(out[pid], tname)
		}
	}
	return out
}

func buildDistributions(ratings []sqlcdb.ListRatingsForProfileRow) map[string][]int {
	// 10 buckets: 0-9, 10-19, ..., 90-100
	dist := map[string][]int{
		"looks":      make([]int, 10),
		"competence": make([]int, 10),
		"real":       make([]int, 10),
		"humble":     make([]int, 10),
		"normality":  make([]int, 10),
	}
	bucket := func(v int64) int {
		if v >= 100 {
			return 9
		}
		if v < 0 {
			return 0
		}
		return int(v / 10)
	}
	for _, r := range ratings {
		dist["looks"][bucket(r.Looks)]++
		dist["competence"][bucket(r.Competence)]++
		dist["real"][bucket(r.RealScore)]++
		dist["humble"][bucket(r.Humble)]++
		dist["normality"][bucket(r.Normality)]++
	}
	return dist
}

func computeExtremes(count int64, looks, comp, realAvg, humble, norm sql.NullFloat64) map[string]any {
	if count == 0 {
		return map[string]any{"highest": nil, "lowest": nil}
	}
	type attrScore struct {
		Key   string  `json:"key"`
		Label string  `json:"label"`
		Value float64 `json:"value"`
	}
	items := []attrScore{
		{"looks", "Looks", looks.Float64},
		{"competence", "Competence", comp.Float64},
		{"real", "Real", realAvg.Float64},
		{"humble", "Humble", humble.Float64},
		{"normality", "Normality", norm.Float64},
	}
	high, low := items[0], items[0]
	for _, it := range items[1:] {
		if it.Value > high.Value {
			high = it
		}
		if it.Value < low.Value {
			low = it
		}
	}
	return map[string]any{
		"highest": high,
		"lowest":  low,
	}
}

func buildHistorySeries(revs []sqlcdb.ListScoreRevisionsForProfileRow) []map[string]any {
	type scores struct {
		l, c, r, h, n int64
	}
	active := map[string]scores{}
	out := make([]map[string]any, 0, len(revs))
	for _, rev := range revs {
		if rev.Action == "delete" {
			delete(active, rev.MemberID)
		} else if rev.Looks.Valid {
			active[rev.MemberID] = scores{
				l: rev.Looks.Int64,
				c: rev.Competence.Int64,
				r: rev.RealScore.Int64,
				h: rev.Humble.Int64,
				n: rev.Normality.Int64,
			}
		}
		cnt := len(active)
		pt := map[string]any{
			"at":          rev.CreatedAt,
			"action":      rev.Action,
			"ratingCount": cnt,
		}
		if cnt > 0 {
			var sl, sc, sr, sh, sn float64
			for _, v := range active {
				sl += float64(v.l)
				sc += float64(v.c)
				sr += float64(v.r)
				sh += float64(v.h)
				sn += float64(v.n)
			}
			f := float64(cnt)
			pt["looks"] = sl / f
			pt["competence"] = sc / f
			pt["real"] = sr / f
			pt["humble"] = sh / f
			pt["normality"] = sn / f
		} else {
			pt["looks"] = nil
			pt["competence"] = nil
			pt["real"] = nil
			pt["humble"] = nil
			pt["normality"] = nil
		}
		out = append(out, pt)
	}
	return out
}
