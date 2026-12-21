package api

import (
	"context"
	"database/sql"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/gacha"
)

func (s *Server) loadGachaCandidates(ctx context.Context) ([]gacha.ProfileCandidate, error) {
	rows, err := s.Store.DB.QueryContext(ctx, `
		SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(c.name, ''), COALESCE(c.color, '#B29AFF'),
		       p.avatar_seed, p.avatar_path, ps.rating_count,
		       ps.looks_avg, ps.competence_avg, ps.real_avg, ps.humble_avg, ps.normality_avg
		FROM profiles p
		JOIN profile_stats ps ON ps.profile_id = p.id
		LEFT JOIN categories c ON c.id = p.category_id
		WHERE p.deleted_at IS NULL
		  AND ps.rating_count > 0
		  AND ps.looks_avg IS NOT NULL
		  AND ps.competence_avg IS NOT NULL
		  AND ps.real_avg IS NOT NULL
		  AND ps.humble_avg IS NOT NULL
		  AND ps.normality_avg IS NOT NULL
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []gacha.ProfileCandidate
	for rows.Next() {
		var c gacha.ProfileCandidate
		var avPath string
		if err := rows.Scan(
			&c.ID, &c.DisplayName, &c.Nickname, &c.Gender, &c.CategoryName, &c.CategoryColor,
			&c.AvatarSeed, &avPath, &c.RatingCount,
			&c.Looks, &c.Competence, &c.Real, &c.Humble, &c.Normality,
		); err != nil {
			continue
		}
		c.HasAvatar = avPath != ""
		c.AvatarURL = avatarURL(c.ID, avPath)
		c.OverallScore = gacha.ComputeOverall(c.Looks, c.Competence, c.Real, c.Humble, c.Normality)
		list = append(list, c)
	}

	sort.Slice(list, func(i, j int) bool {
		if list[i].OverallScore != list[j].OverallScore {
			return list[i].OverallScore > list[j].OverallScore
		}
		if list[i].RatingCount != list[j].RatingCount {
			return list[i].RatingCount > list[j].RatingCount
		}
		return strings.ToLower(list[i].DisplayName) < strings.ToLower(list[j].DisplayName)
	})
	return list, nil
}

func loadPityState(ctx context.Context, q interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}, memberID string, banner gacha.BannerKey) gacha.PityState {
	st := gacha.PityState{
		Banner:      banner,
		SoftPity5At: gacha.SoftPity5Start,
		HardPity5At: gacha.HardPity5,
		HardPity4At: gacha.HardPity4,
	}
	var g5, g4 int
	err := q.QueryRowContext(ctx, `
		SELECT pity_5, pity_4, guaranteed_5, guaranteed_4, total_pulls, total_5_stars, total_4_stars
		FROM gacha_pity_state
		WHERE member_id = ? AND banner_key = ?
	`, memberID, string(banner)).Scan(
		&st.Pity5, &st.Pity4, &g5, &g4, &st.TotalPulls, &st.Total5Stars, &st.Total4Stars,
	)
	if err == nil {
		st.Guaranteed5 = g5 == 1
		st.Guaranteed4 = g4 == 1
	}
	st.CurrentRate5 = gacha.FiveStarRate(st.Pity5 + 1)
	return st
}

func savePityStateTx(ctx context.Context, tx *sql.Tx, memberID string, st gacha.PityState, now string) error {
	g5, g4 := 0, 0
	if st.Guaranteed5 {
		g5 = 1
	}
	if st.Guaranteed4 {
		g4 = 1
	}
	_, err := tx.ExecContext(ctx, `
		INSERT INTO gacha_pity_state
			(member_id, banner_key, pity_5, pity_4, guaranteed_5, guaranteed_4, total_pulls, total_5_stars, total_4_stars, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(member_id, banner_key) DO UPDATE SET
			pity_5 = excluded.pity_5,
			pity_4 = excluded.pity_4,
			guaranteed_5 = excluded.guaranteed_5,
			guaranteed_4 = excluded.guaranteed_4,
			total_pulls = excluded.total_pulls,
			total_5_stars = excluded.total_5_stars,
			total_4_stars = excluded.total_4_stars,
			updated_at = excluded.updated_at
	`, memberID, string(st.Banner), st.Pity5, st.Pity4, g5, g4, st.TotalPulls, st.Total5Stars, st.Total4Stars, now)
	return err
}

func (s *Server) handleGachaState(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	ctx := r.Context()

	candidates, err := s.loadGachaCandidates(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load gacha pool")
		return
	}
	pools := gacha.BuildPools(candidates, time.Now().UTC())

	pityFeatured := loadPityState(ctx, s.Store.DB, u.MemberID, gacha.BannerFeatured)
	pityStandard := loadPityState(ctx, s.Store.DB, u.MemberID, gacha.BannerStandard)

	var ownedCount int64
	_ = s.Store.DB.QueryRowContext(ctx, `
		SELECT COUNT(*)
		FROM gacha_collection gc
		JOIN profiles p ON p.id = gc.profile_id
		WHERE gc.member_id = ? AND p.deleted_at IS NULL
	`, u.MemberID).Scan(&ownedCount)

	nonNil := func(list []gacha.ProfileCandidate) []gacha.ProfileCandidate {
		if list == nil {
			return []gacha.ProfileCandidate{}
		}
		return list
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"threshold5Star": gacha.FiveStarThreshold,
		"thresholds": map[string]float64{
			"fiveStar":  gacha.FiveStarThreshold,
			"fourStar":  gacha.FourStarThreshold,
			"threeStar": gacha.ThreeStarThreshold,
			"twoStar":   gacha.TwoStarThreshold,
		},
		"rotationWeekLabel": pools.RotationWeekLabel,
		"fallback5Star":     pools.Fallback5Star,
		"fallback4Star":     pools.Fallback4Star,
		"fallback3Star":     pools.Fallback3Star,
		"fallback2Star":     pools.Fallback2Star,
		"fallback1Star":     pools.Fallback1Star,
		"totalRatedCount":   len(candidates),
		"ownedCount":        ownedCount,
		"banners": map[string]any{
			"featured": map[string]any{
				"key":       "featured",
				"title":     "Prism Spotlight",
				"subtitle":  "Weekly rate-up banner · 50/50 with Guarantee",
				"featured5": pools.Featured5,
				"featured4": nonNil(pools.Featured4),
				"pity":      pityFeatured,
			},
			"standard": map[string]any{
				"key":       "standard",
				"title":     "Permanent Collection",
				"subtitle":  "All 5★–1★ rated profiles at equal tier odds",
				"featured5": pools.Featured5,
				"featured4": nonNil(pools.Featured4),
				"pity":      pityStandard,
			},
		},
		"pools": map[string]any{
			"fiveStars":  nonNil(pools.FiveStars),
			"fourStars":  nonNil(pools.FourStars),
			"threeStars": nonNil(pools.ThreeStars),
			"twoStars":   nonNil(pools.TwoStars),
			"oneStars":   nonNil(pools.OneStars),
			"keepsakes":  gacha.Keepsakes,
		},
		"rates": map[string]any{
			"base5Star":     gacha.BaseFiveStarRate,
			"softPity5At":   gacha.SoftPity5Start,
			"softPitySlope": gacha.SoftPity5Slope,
			"hardPity5At":   gacha.HardPity5,
			"base4Star":     gacha.BaseFourStarRate,
			"hardPity4At":   gacha.HardPity4,
			"base3Star":     gacha.BaseThreeStarRate,
			"base2Star":     gacha.BaseTwoStarRate,
			"base1Star":     gacha.BaseOneStarRate,
		},
	})
}

func (s *Server) handleGachaPull(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	var req struct {
		Banner string `json:"banner"`
		Count  int    `json:"count"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid pull request")
		return
	}
	banner := gacha.BannerKey(strings.TrimSpace(req.Banner))
	if banner != gacha.BannerFeatured && banner != gacha.BannerStandard {
		writeError(w, http.StatusBadRequest, "banner must be featured or standard")
		return
	}
	if req.Count != 1 && req.Count != 10 {
		writeError(w, http.StatusBadRequest, "count must be 1 or 10")
		return
	}

	ctx := r.Context()
	candidates, err := s.loadGachaCandidates(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load gacha pool")
		return
	}
	if len(candidates) == 0 {
		writeError(w, http.StatusBadRequest, "rate at least one profile before opening packs")
		return
	}
	pools := gacha.BuildPools(candidates, time.Now().UTC())

	tx, err := s.Store.DB.BeginTx(ctx, nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to begin gacha transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()

	state := loadPityState(ctx, tx, u.MemberID, banner)
	rng := gacha.NewCryptoRNG()
	batchID := auth.NewID("gbt")
	nowBase := time.Now().UTC()

	results := make([]map[string]any, 0, req.Count)
	highestRarity := 1

	for i := 0; i < req.Count; i++ {
		out := gacha.RollOnce(&state, pools, rng)
		if out.Rarity > highestRarity {
			highestRarity = out.Rarity
		}
		ts := nowBase.Add(time.Duration(i) * time.Millisecond).Format(time.RFC3339Nano)
		pullID := auth.NewID("gpl")

		isFeatInt, wasGuarInt := 0, 0
		if out.IsFeatured {
			isFeatInt = 1
		}
		if out.WasGuaranteed {
			wasGuarInt = 1
		}

		if out.ItemKind == "profile" && out.Profile != nil {
			p := out.Profile
			var prevCopies int
			_ = tx.QueryRowContext(ctx, `SELECT copies FROM gacha_collection WHERE member_id = ? AND profile_id = ?`, u.MemberID, p.ID).Scan(&prevCopies)
			newCopies := prevCopies + 1
			isNew := prevCopies == 0
			constellation := newCopies - 1
			if constellation > 6 {
				constellation = 6
			}

			_, err := tx.ExecContext(ctx, `
				INSERT INTO gacha_collection (member_id, profile_id, copies, highest_rarity, first_pulled_at, last_pulled_at)
				VALUES (?, ?, 1, ?, ?, ?)
				ON CONFLICT(member_id, profile_id) DO UPDATE SET
					copies = gacha_collection.copies + 1,
					highest_rarity = MAX(gacha_collection.highest_rarity, excluded.highest_rarity),
					last_pulled_at = excluded.last_pulled_at
			`, u.MemberID, p.ID, out.Rarity, ts, ts)
			if err != nil {
				writeError(w, http.StatusInternalServerError, "failed to update collection")
				return
			}

			_, err = tx.ExecContext(ctx, `
				INSERT INTO gacha_pulls
					(id, member_id, banner_key, batch_id, rarity, item_kind, profile_id, keepsake_key, item_name, overall_score, is_featured, was_guaranteed, constellation, pity_5_at_pull, pity_4_at_pull, created_at)
				VALUES (?, ?, ?, ?, ?, 'profile', ?, '', ?, ?, ?, ?, ?, ?, ?, ?)
			`, pullID, u.MemberID, string(banner), batchID, out.Rarity, p.ID, p.DisplayName, p.OverallScore, isFeatInt, wasGuarInt, constellation, out.Pity5AtPull, out.Pity4AtPull, ts)
			if err != nil {
				writeError(w, http.StatusInternalServerError, "failed to record pull history")
				return
			}

			results = append(results, map[string]any{
				"id":            pullID,
				"rarity":        out.Rarity,
				"itemKind":      "profile",
				"isNew":         isNew,
				"copies":        newCopies,
				"constellation": constellation,
				"isFeatured":    out.IsFeatured,
				"wasGuaranteed": out.WasGuaranteed,
				"fakeOut":       false,
				"pity5AtPull":   out.Pity5AtPull,
				"pity4AtPull":   out.Pity4AtPull,
				"profile":       p,
			})
		} else if out.Keepsake != nil {
			ks := out.Keepsake
			_, err := tx.ExecContext(ctx, `
				INSERT INTO gacha_pulls
					(id, member_id, banner_key, batch_id, rarity, item_kind, profile_id, keepsake_key, item_name, overall_score, is_featured, was_guaranteed, constellation, pity_5_at_pull, pity_4_at_pull, created_at)
				VALUES (?, ?, ?, ?, ?, 'keepsake', NULL, ?, ?, NULL, 0, 0, 0, ?, ?, ?)
			`, pullID, u.MemberID, string(banner), batchID, out.Rarity, ks.Key, ks.Name, out.Pity5AtPull, out.Pity4AtPull, ts)
			if err != nil {
				writeError(w, http.StatusInternalServerError, "failed to record keepsake pull")
				return
			}
			results = append(results, map[string]any{
				"id":          pullID,
				"rarity":      out.Rarity,
				"itemKind":    "keepsake",
				"isNew":       false,
				"pity5AtPull": out.Pity5AtPull,
				"pity4AtPull": out.Pity4AtPull,
				"keepsake":    ks,
			})
		}
	}

	state.CurrentRate5 = gacha.FiveStarRate(state.Pity5 + 1)
	if err := savePityStateTx(ctx, tx, u.MemberID, state, auth.NowUTC()); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to persist pity state")
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit pull batch")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"batchId":       batchID,
		"banner":        banner,
		"count":         req.Count,
		"highestRarity": highestRarity,
		"packFakeOut":   false,
		"pulls":         results,
		"pity":          state,
	})
}

func (s *Server) handleGachaHistory(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	qp := r.URL.Query()
	banner := strings.TrimSpace(qp.Get("banner"))
	page := parseIntDefault(qp.Get("page"), 1, 1, 1000)
	pageSize := parseIntDefault(qp.Get("pageSize"), 20, 1, 50)
	offset := (page - 1) * pageSize

	where := "member_id = ?"
	args := []any{u.MemberID}
	if banner == "featured" || banner == "standard" {
		where += " AND banner_key = ?"
		args = append(args, banner)
	}

	var total int64
	_ = s.Store.DB.QueryRowContext(r.Context(), "SELECT COUNT(*) FROM gacha_pulls WHERE "+where, args...).Scan(&total)

	rows, err := s.Store.DB.QueryContext(r.Context(), `
		SELECT id, banner_key, batch_id, rarity, item_kind, COALESCE(profile_id, ''), keepsake_key, item_name,
		       overall_score, is_featured, was_guaranteed, constellation, pity_5_at_pull, pity_4_at_pull, created_at
		FROM gacha_pulls
		WHERE `+where+`
		ORDER BY created_at DESC
		LIMIT ? OFFSET ?
	`, append(args, pageSize, offset)...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load pull history")
		return
	}
	defer rows.Close()

	items := make([]map[string]any, 0, pageSize)
	for rows.Next() {
		var (
			id, bkey, batchID, kind, pid, kkey, name, createdAt string
			rarity, isFeat, wasGuar, cons, p5, p4               int
			overall                                             sql.NullFloat64
		)
		if err := rows.Scan(&id, &bkey, &batchID, &rarity, &kind, &pid, &kkey, &name, &overall, &isFeat, &wasGuar, &cons, &p5, &p4, &createdAt); err == nil {
			items = append(items, map[string]any{
				"id":            id,
				"banner":        bkey,
				"batchId":       batchID,
				"rarity":        rarity,
				"itemKind":      kind,
				"profileId":     pid,
				"keepsakeKey":   kkey,
				"itemName":      name,
				"overallScore":  nullFloatPtr(overall),
				"isFeatured":    isFeat == 1,
				"wasGuaranteed": wasGuar == 1,
				"constellation": cons,
				"pity5AtPull":   p5,
				"pity4AtPull":   p4,
				"createdAt":     createdAt,
			})
		}
	}

	totalPages := max(1, int((total+int64(pageSize)-1)/int64(pageSize)))
	writeJSON(w, http.StatusOK, map[string]any{
		"items":      items,
		"page":       page,
		"pageSize":   pageSize,
		"total":      total,
		"totalPages": totalPages,
	})
}

func (s *Server) handleGachaCollection(w http.ResponseWriter, r *http.Request) {
	u, _ := auth.UserFromContext(r.Context())
	ctx := r.Context()

	candidates, err := s.loadGachaCandidates(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load profiles")
		return
	}

	owned := map[string]struct {
		copies        int
		highestRarity int
		firstAt       string
		lastAt        string
	}{}
	if rows, err := s.Store.DB.QueryContext(ctx, `
		SELECT profile_id, copies, highest_rarity, first_pulled_at, last_pulled_at
		FROM gacha_collection
		WHERE member_id = ?
	`, u.MemberID); err == nil {
		for rows.Next() {
			var pid, fa, la string
			var cp, hr int
			if err := rows.Scan(&pid, &cp, &hr, &fa, &la); err == nil {
				owned[pid] = struct {
					copies        int
					highestRarity int
					firstAt       string
					lastAt        string
				}{cp, hr, fa, la}
			}
		}
		_ = rows.Close()
	}

	entries := make([]map[string]any, 0, len(candidates))
	ownedTotal := 0
	for _, c := range candidates {
		currentRarity := gacha.RarityForScore(c.OverallScore)
		ow, ok := owned[c.ID]
		constellation := 0
		copies := 0
		if ok {
			ownedTotal++
			copies = ow.copies
			constellation = min(6, ow.copies-1)
		}
		entries = append(entries, map[string]any{
			"profile":       c,
			"currentRarity": currentRarity,
			"owned":         ok,
			"copies":        copies,
			"constellation": constellation,
			"firstPulledAt": ow.firstAt,
			"lastPulledAt":  ow.lastAt,
		})
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ownedCount": ownedTotal,
		"totalCount": len(candidates),
		"entries":    entries,
	})
}
