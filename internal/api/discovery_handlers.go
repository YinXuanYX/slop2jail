package api

import (
	"database/sql"
	"fmt"
	"math/rand"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/badges"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/go-chi/chi/v5"
)

func (s *Server) handleHome(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	ctx := r.Context()
	trendDays := s.trendWindowDays(r)
	since := time.Now().UTC().AddDate(0, 0, -trendDays).Format(time.RFC3339Nano)

	// 1. New profiles (latest 8)
	newProfiles := make([]map[string]any, 0, 8)
	if rows, err := s.Store.DB.QueryContext(ctx, `
		SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(c.name, ''), COALESCE(c.color, '#B29AFF'),
		       p.avatar_seed, p.avatar_path, p.created_at, COALESCE(ps.rating_count, 0),
		       ps.looks_avg, ps.competence_avg, ps.real_avg, ps.humble_avg, ps.normality_avg
		FROM profiles p
		LEFT JOIN categories c ON c.id = p.category_id
		LEFT JOIN profile_stats ps ON ps.profile_id = p.id
		WHERE p.deleted_at IS NULL
		ORDER BY p.created_at DESC
		LIMIT 8
	`); err == nil {
		for rows.Next() {
			var id, dn, nn, gender, cn, cc, seed, av, cat string
			var cnt int64
			var l, c, rl, h, n sql.NullFloat64
			if err := rows.Scan(&id, &dn, &nn, &gender, &cn, &cc, &seed, &av, &cat, &cnt, &l, &c, &rl, &h, &n); err == nil {
				newProfiles = append(newProfiles, map[string]any{
					"id": id, "displayName": dn, "nickname": nn, "gender": gender,
					"categoryName": cn, "categoryColor": cc,
					"avatarSeed": seed, "hasAvatar": av != "", "avatarUrl": avatarURL(id, av),
					"createdAt": cat,
					"stats":     formatProfileStats(cnt, l, c, rl, h, n),
				})
			}
		}
		_ = rows.Close()
	}

	// 2. Unrated eligible profiles for current member (up to 8)
	unratedProfiles := make([]map[string]any, 0, 8)
	if rows, err := s.Store.DB.QueryContext(ctx, `
		SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(c.name, ''), COALESCE(c.color, '#B29AFF'),
		       p.avatar_seed, p.avatar_path, COALESCE(ps.rating_count, 0)
		FROM profiles p
		LEFT JOIN categories c ON c.id = p.category_id
		LEFT JOIN profile_stats ps ON ps.profile_id = p.id
		LEFT JOIN ratings mr ON mr.profile_id = p.id AND mr.member_id = ?
		WHERE p.deleted_at IS NULL AND mr.id IS NULL AND (p.linked_member_id IS NULL OR p.linked_member_id != ?)
		ORDER BY p.created_at DESC
		LIMIT 8
	`, u.MemberID, u.MemberID); err == nil {
		for rows.Next() {
			var id, dn, nn, gender, cn, cc, seed, av string
			var cnt int64
			if err := rows.Scan(&id, &dn, &nn, &gender, &cn, &cc, &seed, &av, &cnt); err == nil {
				unratedProfiles = append(unratedProfiles, map[string]any{
					"id": id, "displayName": dn, "nickname": nn, "gender": gender,
					"categoryName": cn, "categoryColor": cc,
					"avatarSeed": seed, "hasAvatar": av != "", "avatarUrl": avatarURL(id, av),
					"ratingCount": cnt,
				})
			}
		}
		_ = rows.Close()
	}

	// 3. Trending profiles (default measure: recent distinct raters in trend window)
	trendingProfiles := make([]map[string]any, 0, 8)
	if rows, err := s.Store.DB.QueryContext(ctx, `
		SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(c.name, ''), COALESCE(c.color, '#B29AFF'),
		       p.avatar_seed, p.avatar_path,
		       COUNT(DISTINCT sr.member_id) AS recent_raters,
		       COALESCE(ps.rating_count, 0),
		       ps.looks_avg, ps.competence_avg, ps.real_avg, ps.humble_avg, ps.normality_avg
		FROM score_revisions sr
		JOIN profiles p ON p.id = sr.profile_id
		LEFT JOIN categories c ON c.id = p.category_id
		LEFT JOIN profile_stats ps ON ps.profile_id = p.id
		WHERE p.deleted_at IS NULL AND sr.action IN ('create', 'update') AND sr.created_at >= ?
		GROUP BY p.id
		ORDER BY recent_raters DESC, MAX(sr.created_at) DESC
		LIMIT 8
	`, since); err == nil {
		for rows.Next() {
			var id, dn, nn, gender, cn, cc, seed, av string
			var recentRaters, cnt int64
			var l, c, rl, h, n sql.NullFloat64
			if err := rows.Scan(&id, &dn, &nn, &gender, &cn, &cc, &seed, &av, &recentRaters, &cnt, &l, &c, &rl, &h, &n); err == nil {
				trendingProfiles = append(trendingProfiles, map[string]any{
					"id": id, "displayName": dn, "nickname": nn, "gender": gender,
					"categoryName": cn, "categoryColor": cc,
					"avatarSeed": seed, "hasAvatar": av != "", "avatarUrl": avatarURL(id, av),
					"recentDistinctRaters": recentRaters,
					"stats":                formatProfileStats(cnt, l, c, rl, h, n),
				})
			}
		}
		_ = rows.Close()
	}

	// 4. Attribute Leaders (1 per each of the 5 individual attributes — NEVER overall!)
	attrs := []struct {
		key, label, col string
	}{
		{"looks", "Looks", "looks_avg"},
		{"competence", "Competence", "competence_avg"},
		{"real", "Real", "real_avg"},
		{"humble", "Humble", "humble_avg"},
		{"normality", "Normality", "normality_avg"},
	}
	attributeLeaders := make([]map[string]any, 0, 5)
	for _, a := range attrs {
		var id, dn, gender, seed, av string
		var score float64
		var cnt int64
		err := s.Store.DB.QueryRowContext(ctx, fmt.Sprintf(`
			SELECT p.id, p.display_name, p.gender, p.avatar_seed, p.avatar_path, ps.%s, ps.rating_count
			FROM profiles p
			JOIN profile_stats ps ON ps.profile_id = p.id
			WHERE p.deleted_at IS NULL AND ps.rating_count > 0 AND ps.%s IS NOT NULL
			ORDER BY ps.%s DESC, ps.rating_count DESC, p.display_name COLLATE NOCASE ASC
			LIMIT 1
		`, a.col, a.col, a.col)).Scan(&id, &dn, &gender, &seed, &av, &score, &cnt)
		if err == nil {
			attributeLeaders = append(attributeLeaders, map[string]any{
				"attribute":   a.key,
				"label":       a.label,
				"profileId":   id,
				"displayName": dn,
				"gender":      gender,
				"avatarSeed":  seed,
				"hasAvatar":   av != "",
				"avatarUrl":   avatarURL(id, av),
				"score":       score,
				"ratingCount": cnt,
			})
		} else {
			attributeLeaders = append(attributeLeaders, map[string]any{
				"attribute": a.key,
				"label":     a.label,
				"leader":    nil,
			})
		}
	}

	// 5. Recent activity feed (strictly scrubbed for anonymity!)
	recentActivity := make([]map[string]any, 0, 15)
	if rows, err := s.Store.DB.QueryContext(ctx, `
		SELECT kind, profile_id, profile_name, member_id, member_display_name, member_username, is_anonymous, created_at
		FROM (
			SELECT 'rating_' || sr.action AS kind, sr.profile_id AS profile_id, p.display_name AS profile_name,
			       sr.member_id AS member_id, m.display_name AS member_display_name, m.username AS member_username,
			       sr.is_anonymous AS is_anonymous, sr.created_at AS created_at
			FROM score_revisions sr
			JOIN profiles p ON p.id = sr.profile_id
			JOIN members m ON m.id = sr.member_id
			WHERE p.deleted_at IS NULL
			UNION ALL
			SELECT 'comment' AS kind, dc.profile_id AS profile_id, p.display_name AS profile_name,
			       dc.member_id AS member_id, m.display_name AS member_display_name, m.username AS member_username,
			       dc.is_anonymous AS is_anonymous, dc.created_at AS created_at
			FROM discussion_comments dc
			JOIN profiles p ON p.id = dc.profile_id
			JOIN members m ON m.id = dc.member_id
			WHERE p.deleted_at IS NULL AND dc.moderated_removed = 0
			UNION ALL
			SELECT 'profile_added' AS kind, p.id AS profile_id, p.display_name AS profile_name,
			       p.created_by AS member_id, m.display_name AS member_display_name, m.username AS member_username,
			       0 AS is_anonymous, p.created_at AS created_at
			FROM profiles p
			JOIN members m ON m.id = p.created_by
			WHERE p.deleted_at IS NULL
		)
		ORDER BY created_at DESC
		LIMIT 15
	`); err == nil {
		for rows.Next() {
			var kind, pid, pname, mid, mdn, mun, createdAt string
			var isAnon int64
			if err := rows.Scan(&kind, &pid, &pname, &mid, &mdn, &mun, &isAnon, &createdAt); err == nil {
				recentActivity = append(recentActivity, map[string]any{
					"kind":        kind,
					"profileId":   pid,
					"profileName": pname,
					"author":      sanitizeAuthor(mid, mdn, mun, isAnon == 1, u.MemberID),
					"createdAt":   createdAt,
				})
			}
		}
		_ = rows.Close()
	}

	// 6. Member summary & achievements
	totalProfiles, _ := s.Store.Queries.CountActiveProfiles(ctx)
	myRated, _ := s.Store.Queries.CountDistinctRatedProfilesByMember(ctx, u.MemberID)
	eligibleCount, _ := s.Store.Queries.CountEligibleProfilesForMember(ctx, sql.NullString{String: u.MemberID, Valid: true})
	achList, _ := badges.EvaluateMemberAchievements(ctx, s.Store.DB, s.Store.Queries, u.MemberID)

	writeJSON(w, http.StatusOK, map[string]any{
		"summary": map[string]any{
			"totalProfiles":        totalProfiles,
			"myRatedCount":         myRated,
			"eligibleCount":        eligibleCount,
			"trendWindowDays":      trendDays,
			"overallFormulaStatus": "undecided",
		},
		"newProfiles":      newProfiles,
		"unratedProfiles":  unratedProfiles,
		"trendingProfiles": trendingProfiles,
		"attributeLeaders": attributeLeaders,
		"recentActivity":   recentActivity,
		"achievements":     achList,
	})
}

func (s *Server) handleLeaderboard(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	qp := r.URL.Query()
	attr := strings.TrimSpace(qp.Get("attribute"))
	if attr == "" {
		attr = "looks"
	}
	if attr == "overall" {
		writeJSON(w, http.StatusOK, map[string]any{
			"attribute": "overall",
			"gated":     true,
			"reason":    "Overall rankings are disabled until the group approves a scoring formula and thresholds.",
			"entries":   []any{},
			"total":     0,
		})
		return
	}
	statsCol, ok := attributeStatsCol(attr)
	if !ok {
		writeError(w, http.StatusBadRequest, "attribute must be looks, competence, real, humble, or normality")
		return
	}
	ratingCol := attr
	if attr == "real" {
		ratingCol = "real_score"
	}

	scope := strings.TrimSpace(qp.Get("scope"))
	if scope != "personal" {
		scope = "group"
	}
	search := strings.TrimSpace(qp.Get("q"))
	categoryID := strings.TrimSpace(qp.Get("categoryId"))
	minCount := parseIntDefault(qp.Get("minCount"), 1, 1, 1000)
	page := parseIntDefault(qp.Get("page"), 1, 1, 10000)
	pageSize := parseIntDefault(qp.Get("pageSize"), 25, 1, 100)

	type rowEntry struct {
		id, displayName, nickname, gender, catName, catColor, seed, av string
		score                                                          float64
		count                                                          int64
	}

	var all []rowEntry
	var where []string
	var args []any

	where = append(where, "p.deleted_at IS NULL")
	if search != "" {
		pat := "%" + search + "%"
		where = append(where, "(p.display_name LIKE ? COLLATE NOCASE OR p.nickname LIKE ? COLLATE NOCASE)")
		args = append(args, pat, pat)
	}
	if categoryID != "" {
		where = append(where, "p.category_id = ?")
		args = append(args, categoryID)
	}

	var query string
	if scope == "personal" {
		where = append(where, "r.member_id = ?")
		args = append(args, u.MemberID)
		query = fmt.Sprintf(`
			SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(c.name, ''), COALESCE(c.color, '#B29AFF'),
			       p.avatar_seed, p.avatar_path, CAST(r.%s AS REAL), COALESCE(ps.rating_count, 1)
			FROM ratings r
			JOIN profiles p ON p.id = r.profile_id
			LEFT JOIN categories c ON c.id = p.category_id
			LEFT JOIN profile_stats ps ON ps.profile_id = p.id
			WHERE %s
			ORDER BY r.%s DESC, p.display_name COLLATE NOCASE ASC
		`, ratingCol, strings.Join(where, " AND "), ratingCol)
	} else {
		where = append(where, fmt.Sprintf("ps.rating_count >= ? AND ps.%s IS NOT NULL", statsCol))
		args = append(args, minCount)
		query = fmt.Sprintf(`
			SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(c.name, ''), COALESCE(c.color, '#B29AFF'),
			       p.avatar_seed, p.avatar_path, ps.%s, ps.rating_count
			FROM profiles p
			JOIN profile_stats ps ON ps.profile_id = p.id
			LEFT JOIN categories c ON c.id = p.category_id
			WHERE %s
			ORDER BY ps.%s DESC, ps.rating_count DESC, p.display_name COLLATE NOCASE ASC
		`, statsCol, strings.Join(where, " AND "), statsCol)
	}

	rows, err := s.Store.DB.QueryContext(r.Context(), query, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load leaderboard")
		return
	}
	defer rows.Close()
	for rows.Next() {
		var e rowEntry
		if err := rows.Scan(&e.id, &e.displayName, &e.nickname, &e.gender, &e.catName, &e.catColor, &e.seed, &e.av, &e.score, &e.count); err == nil {
			all = append(all, e)
		}
	}

	// Previous snapshot ranks for group movement calculation
	prevRanks := map[string]int{}
	if scope == "group" {
		var latestAt string
		_ = s.Store.DB.QueryRowContext(r.Context(), `SELECT COALESCE(MAX(captured_at), '') FROM leaderboard_snapshots WHERE attribute = ?`, attr).Scan(&latestAt)
		if latestAt != "" {
			var prevAt string
			_ = s.Store.DB.QueryRowContext(r.Context(), `
				SELECT COALESCE(MAX(captured_at), '')
				FROM leaderboard_snapshots
				WHERE attribute = ? AND captured_at < ?
			`, attr, latestAt).Scan(&prevAt)
			if prevAt != "" {
				if prows, err := s.Store.DB.QueryContext(r.Context(), `
					SELECT profile_id, rank FROM leaderboard_snapshots WHERE attribute = ? AND captured_at = ?
				`, attr, prevAt); err == nil {
					for prows.Next() {
						var pid string
						var rk int
						if err := prows.Scan(&pid, &rk); err == nil {
							prevRanks[pid] = rk
						}
					}
					_ = prows.Close()
				}
			}
		}
	}

	// Compute standard competition ranks (ties share identical rank!)
	ranked := make([]map[string]any, 0, len(all))
	currRank := 0
	for i, e := range all {
		tied := false
		if i == 0 {
			currRank = 1
		} else if e.score == all[i-1].score {
			tied = true
		} else {
			currRank = i + 1
		}
		if i+1 < len(all) && all[i+1].score == e.score {
			tied = true
		}
		var movement any = nil
		if pr, ok := prevRanks[e.id]; ok {
			movement = pr - currRank // positive = moved up
		}
		ranked = append(ranked, map[string]any{
			"rank":          currRank,
			"tied":          tied,
			"movement":      movement,
			"profileId":     e.id,
			"displayName":   e.displayName,
			"nickname":      e.nickname,
			"gender":        e.gender,
			"categoryName":  e.catName,
			"categoryColor": e.catColor,
			"avatarSeed":    e.seed,
			"hasAvatar":     e.av != "",
			"avatarUrl":     avatarURL(e.id, e.av),
			"score":         e.score,
			"ratingCount":   e.count,
		})
	}

	total := len(ranked)
	start := (page - 1) * pageSize
	if start > total {
		start = total
	}
	end := start + pageSize
	if end > total {
		end = total
	}

	podium := ranked
	if len(podium) > 3 {
		podium = podium[:3]
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"attribute":  attr,
		"scope":      scope,
		"gated":      false,
		"podium":     podium,
		"entries":    ranked[start:end],
		"total":      total,
		"page":       page,
		"pageSize":   pageSize,
		"totalPages": max(1, (total+pageSize-1)/pageSize),
	})
}

func (s *Server) handleLeaderboardHistory(w http.ResponseWriter, r *http.Request) {
	attr := strings.TrimSpace(r.URL.Query().Get("attribute"))
	if _, ok := attributeStatsCol(attr); !ok {
		attr = "looks"
	}
	profileID := strings.TrimSpace(r.URL.Query().Get("profileId"))

	var rows *sql.Rows
	var err error
	if profileID != "" {
		rows, err = s.Store.DB.QueryContext(r.Context(), `
			SELECT ls.profile_id, p.display_name, ls.rank, ls.mean_score, ls.rating_count, ls.captured_at
			FROM leaderboard_snapshots ls
			JOIN profiles p ON p.id = ls.profile_id
			WHERE ls.attribute = ? AND ls.profile_id = ?
			ORDER BY ls.captured_at ASC
			LIMIT 100
		`, attr, profileID)
	} else {
		rows, err = s.Store.DB.QueryContext(r.Context(), `
			SELECT ls.profile_id, p.display_name, ls.rank, ls.mean_score, ls.rating_count, ls.captured_at
			FROM leaderboard_snapshots ls
			JOIN profiles p ON p.id = ls.profile_id
			WHERE ls.attribute = ? AND ls.rank <= 5
			ORDER BY ls.captured_at ASC, ls.rank ASC
			LIMIT 200
		`, attr)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load ranking history")
		return
	}
	defer rows.Close()

	points := make([]map[string]any, 0)
	for rows.Next() {
		var pid, pname, at string
		var rk int
		var score float64
		var cnt int64
		if err := rows.Scan(&pid, &pname, &rk, &score, &cnt, &at); err == nil {
			points = append(points, map[string]any{
				"profileId":   pid,
				"displayName": pname,
				"rank":        rk,
				"score":       score,
				"ratingCount": cnt,
				"capturedAt":  at,
			})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"attribute": attr, "points": points})
}

func (s *Server) handleVersus(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	rawIDs := strings.TrimSpace(r.URL.Query().Get("ids"))
	scope := strings.TrimSpace(r.URL.Query().Get("scope"))
	if scope != "personal" {
		scope = "group"
	}
	if rawIDs == "" {
		writeJSON(w, http.StatusOK, map[string]any{"scope": scope, "profiles": []any{}})
		return
	}
	parts := strings.Split(rawIDs, ",")
	seen := map[string]struct{}{}
	ids := make([]string, 0, len(parts))
	for _, p := range parts {
		id := strings.TrimSpace(p)
		if id != "" {
			if _, ok := seen[id]; !ok {
				seen[id] = struct{}{}
				ids = append(ids, id)
				if len(ids) >= 6 {
					break
				}
			}
		}
	}

	out := make([]map[string]any, 0, len(ids))
	for _, id := range ids {
		prof, err := s.Store.Queries.GetProfileByID(r.Context(), id)
		if err != nil {
			continue
		}
		var scores map[string]any
		if scope == "personal" {
			if mr, err := s.Store.Queries.GetRatingByMemberAndProfile(r.Context(), sqlcdb.GetRatingByMemberAndProfileParams{
				MemberID:  u.MemberID,
				ProfileID: id,
			}); err == nil {
				scores = map[string]any{
					"ratingCount": 1,
					"looks":       float64(mr.Looks),
					"competence":  float64(mr.Competence),
					"real":        float64(mr.RealScore),
					"humble":      float64(mr.Humble),
					"normality":   float64(mr.Normality),
				}
			} else {
				scores = map[string]any{
					"ratingCount": 0,
					"looks":       nil, "competence": nil, "real": nil, "humble": nil, "normality": nil,
				}
			}
		} else {
			scores = formatProfileStats(prof.RatingCount, prof.LooksAvg, prof.CompetenceAvg, prof.RealAvg, prof.HumbleAvg, prof.NormalityAvg)
		}
		out = append(out, map[string]any{
			"id":            prof.ID,
			"displayName":   prof.DisplayName,
			"nickname":      prof.Nickname,
			"gender":        prof.Gender,
			"categoryName":  prof.CategoryName,
			"categoryColor": prof.CategoryColor,
			"avatarSeed":    prof.AvatarSeed,
			"hasAvatar":     prof.AvatarPath != "",
			"avatarUrl":     avatarURL(prof.ID, prof.AvatarPath),
			"scores":        scores,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"scope":    scope,
		"profiles": out,
	})
}

func (s *Server) handleGetTiers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.Store.Queries.ListGroupTiers(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load tier list")
		return
	}
	tiers := map[string][]map[string]any{
		"S": {}, "A": {}, "B": {}, "C": {}, "D": {}, "F": {},
	}
	for _, row := range rows {
		tiers[row.Tier] = append(tiers[row.Tier], map[string]any{
			"profileId":    row.ProfileID,
			"displayName":  row.DisplayName,
			"nickname":     row.Nickname,
			"gender":       row.Gender,
			"avatarSeed":   row.AvatarSeed,
			"hasAvatar":    row.AvatarPath != "",
			"avatarUrl":    avatarURL(row.ProfileID, row.AvatarPath),
			"categoryName": row.CategoryName,
			"ratingCount":  row.RatingCount,
			"tier":         row.Tier,
			"position":     row.Position,
		})
	}

	// Provide paginated/searchable unplaced pool (default 40 items so 5,000 profiles never flood client!)
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	var unplacedRows *sql.Rows
	if q != "" {
		pat := "%" + q + "%"
		unplacedRows, err = s.Store.DB.QueryContext(r.Context(), `
			SELECT p.id, p.display_name, p.nickname, p.gender, p.avatar_seed, p.avatar_path, COALESCE(c.name, ''), COALESCE(ps.rating_count, 0)
			FROM profiles p
			LEFT JOIN categories c ON c.id = p.category_id
			LEFT JOIN profile_stats ps ON ps.profile_id = p.id
			LEFT JOIN group_tiers gt ON gt.profile_id = p.id
			WHERE p.deleted_at IS NULL AND gt.profile_id IS NULL
			  AND (p.display_name LIKE ? COLLATE NOCASE OR p.nickname LIKE ? COLLATE NOCASE)
			ORDER BY p.display_name COLLATE NOCASE ASC
			LIMIT 40
		`, pat, pat)
	} else {
		unplacedRows, err = s.Store.DB.QueryContext(r.Context(), `
			SELECT p.id, p.display_name, p.nickname, p.gender, p.avatar_seed, p.avatar_path, COALESCE(c.name, ''), COALESCE(ps.rating_count, 0)
			FROM profiles p
			LEFT JOIN categories c ON c.id = p.category_id
			LEFT JOIN profile_stats ps ON ps.profile_id = p.id
			LEFT JOIN group_tiers gt ON gt.profile_id = p.id
			WHERE p.deleted_at IS NULL AND gt.profile_id IS NULL
			ORDER BY COALESCE(ps.rating_count, 0) DESC, p.created_at DESC
			LIMIT 40
		`)
	}
	unplaced := make([]map[string]any, 0)
	if err == nil && unplacedRows != nil {
		for unplacedRows.Next() {
			var id, dn, nn, gender, seed, av, cn string
			var cnt int64
			if err := unplacedRows.Scan(&id, &dn, &nn, &gender, &seed, &av, &cn, &cnt); err == nil {
				unplaced = append(unplaced, map[string]any{
					"profileId":    id,
					"displayName":  dn,
					"nickname":     nn,
					"gender":       gender,
					"avatarSeed":   seed,
					"hasAvatar":    av != "",
					"avatarUrl":    avatarURL(id, av),
					"categoryName": cn,
					"ratingCount":  cnt,
				})
			}
		}
		_ = unplacedRows.Close()
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"tiers":            tiers,
		"unplaced":         unplaced,
		"autoTiersGated":   true,
		"autoTiersMessage": "Automatic group tiers are disabled until the group decides an overall scoring formula and tier thresholds.",
	})
}

func (s *Server) handlePlaceInTier(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	profileID := chi.URLParam(r, "profileId")
	var req struct {
		Tier     string `json:"tier"`
		Position int    `json:"position"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid tier placement payload")
		return
	}
	switch req.Tier {
	case "S", "A", "B", "C", "D", "F":
	default:
		writeError(w, http.StatusBadRequest, "tier must be one of S, A, B, C, D, F")
		return
	}

	tx, err := s.Store.DB.BeginTx(ctx, nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "transaction failed")
		return
	}
	defer func() { _ = tx.Rollback() }()
	q := s.Store.Queries.WithTx(tx)

	if _, err := q.GetProfileByID(ctx, profileID); err != nil {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}
	ids, err := q.ListProfileIDsInTier(ctx, req.Tier)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load tier")
		return
	}
	ids = slices.DeleteFunc(ids, func(id string) bool { return id == profileID })
	ids = slices.Insert(ids, min(max(req.Position, 0), len(ids)), profileID)
	for i, id := range ids {
		if err := q.UpsertGroupTier(ctx, sqlcdb.UpsertGroupTierParams{
			ProfileID: id, Tier: req.Tier, Position: int64(i),
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to save tier placement")
			return
		}
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit tier placement")
		return
	}
	s.Hub.Broadcast("tiers_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleRemoveFromTier(w http.ResponseWriter, r *http.Request) {
	profileID := chi.URLParam(r, "profileId")
	if err := s.Store.Queries.DeleteGroupTier(r.Context(), profileID); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to remove tier placement")
		return
	}
	s.Hub.Broadcast("tiers_updated", profileID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleRandomDraw(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	qp := r.URL.Query()
	filter := strings.TrimSpace(qp.Get("filter")) // all, unrated, category, recent
	categoryID := strings.TrimSpace(qp.Get("categoryId"))
	excludeRaw := strings.TrimSpace(qp.Get("exclude"))

	var where []string
	var args []any

	// Always exclude deleted profiles and member's own linked profile
	where = append(where, "p.deleted_at IS NULL")
	where = append(where, "(p.linked_member_id IS NULL OR p.linked_member_id != ?)")
	args = append(args, u.MemberID)

	switch filter {
	case "unrated":
		where = append(where, "NOT EXISTS (SELECT 1 FROM ratings mr WHERE mr.profile_id = p.id AND mr.member_id = ?)")
		args = append(args, u.MemberID)
	case "category":
		if categoryID != "" {
			where = append(where, "p.category_id = ?")
			args = append(args, categoryID)
		}
	case "recent":
		cutoff := time.Now().UTC().AddDate(0, 0, -14).Format(time.RFC3339Nano)
		where = append(where, "p.created_at >= ?")
		args = append(args, cutoff)
	}

	// Count total eligible before session exclusions
	var totalEligible int64
	_ = s.Store.DB.QueryRowContext(r.Context(), fmt.Sprintf(`SELECT COUNT(*) FROM profiles p WHERE %s`, strings.Join(where, " AND ")), args...).Scan(&totalEligible)

	excludeIDs := make([]string, 0)
	if excludeRaw != "" {
		for _, id := range strings.Split(excludeRaw, ",") {
			id = strings.TrimSpace(id)
			if id != "" {
				excludeIDs = append(excludeIDs, id)
			}
		}
	}
	if len(excludeIDs) > 0 {
		ph := make([]string, len(excludeIDs))
		for i, id := range excludeIDs {
			ph[i] = "?"
			args = append(args, id)
		}
		where = append(where, fmt.Sprintf("p.id NOT IN (%s)", strings.Join(ph, ",")))
	}

	var remaining int64
	if err := s.Store.DB.QueryRowContext(r.Context(), fmt.Sprintf(`SELECT COUNT(*) FROM profiles p WHERE %s`, strings.Join(where, " AND ")), args...).Scan(&remaining); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to count draw pool")
		return
	}

	if remaining == 0 {
		writeJSON(w, http.StatusOK, map[string]any{
			"exhausted":          true,
			"remainingCount":     0,
			"totalEligibleCount": totalEligible,
			"profile":            nil,
		})
		return
	}

	// O(1) random offset selection (works smoothly even at 5,000+ profiles!)
	offset := rand.Int63n(remaining)
	var chosenID string
	query := fmt.Sprintf(`SELECT p.id FROM profiles p WHERE %s LIMIT 1 OFFSET ?`, strings.Join(where, " AND "))
	if err := s.Store.DB.QueryRowContext(r.Context(), query, append(args, offset)...).Scan(&chosenID); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to draw profile")
		return
	}

	prof, err := s.Store.Queries.GetProfileByID(r.Context(), chosenID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load drawn profile")
		return
	}

	tagRows, _ := s.Store.Queries.ListProfileTags(r.Context(), prof.ID)
	tags := make([]string, 0, len(tagRows))
	for _, t := range tagRows {
		tags = append(tags, t.Name)
	}

	var myRating any = nil
	if mr, err := s.Store.Queries.GetRatingByMemberAndProfile(r.Context(), sqlcdb.GetRatingByMemberAndProfileParams{
		MemberID:  u.MemberID,
		ProfileID: prof.ID,
	}); err == nil {
		var myReview string
		_ = s.Store.DB.QueryRowContext(r.Context(), `SELECT body FROM reviews WHERE rating_id = ?`, mr.ID).Scan(&myReview)
		myRating = map[string]any{
			"id":          mr.ID,
			"looks":       mr.Looks,
			"competence":  mr.Competence,
			"real":        mr.RealScore,
			"humble":      mr.Humble,
			"normality":   mr.Normality,
			"isAnonymous": mr.IsAnonymous == 1,
			"version":     mr.Version,
			"review":      myReview,
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"exhausted":          false,
		"remainingCount":     remaining,
		"totalEligibleCount": totalEligible,
		"profile": map[string]any{
			"id":            prof.ID,
			"displayName":   prof.DisplayName,
			"nickname":      prof.Nickname,
			"gender":        prof.Gender,
			"categoryId":    prof.CategoryID.String,
			"categoryName":  prof.CategoryName,
			"categoryColor": prof.CategoryColor,
			"description":   prof.Description,
			"avatarSeed":    prof.AvatarSeed,
			"hasAvatar":     prof.AvatarPath != "",
			"avatarUrl":     avatarURL(prof.ID, prof.AvatarPath),
			"tags":          tags,
			"stats":         formatProfileStats(prof.RatingCount, prof.LooksAvg, prof.CompetenceAvg, prof.RealAvg, prof.HumbleAvg, prof.NormalityAvg),
			"myRating":      myRating,
		},
	})
}

func (s *Server) handleAchievements(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	memberAch, err := badges.EvaluateMemberAchievements(r.Context(), s.Store.DB, s.Store.Queries, u.MemberID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to evaluate achievements")
		return
	}
	defs, err := s.Store.Queries.ListAchievementDefinitions(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load achievement definitions")
		return
	}
	profileDefs := make([]map[string]any, 0)
	for _, d := range defs {
		if d.Scope != "profile" {
			continue
		}
		profileDefs = append(profileDefs, map[string]any{
			"key":            d.Key,
			"title":          d.Title,
			"description":    d.Description,
			"ruleType":       d.RuleType,
			"threshold":      d.Threshold,
			"minSampleSize":  d.MinSampleSize,
			"icon":           d.Icon,
			"gatedByFormula": d.GatedByFormula == 1,
			"enabled":        d.Enabled == 1,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"memberAchievements": memberAch,
		"profileBadges":      profileDefs,
	})
}
