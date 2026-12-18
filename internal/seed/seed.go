package seed

import (
	"context"
	"database/sql"
	"fmt"
	"math/rand"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
)

// SeedDemo inserts an opt-in fictional friend group & character roster for local development and screenshots.
// Never call this automatically in production.
func SeedDemo(ctx context.Context, store *db.Store) error {
	now := time.Now().UTC()

	members := []struct {
		username, display, role, password string
	}{
		{"aria", "Aria Chen", "admin", "FacetDemo123!"},
		{"marcus", "Marcus Vance", "member", "FacetDemo123!"},
		{"sora", "Sora Takahashi", "member", "FacetDemo123!"},
		{"devon", "Devon Patel", "member", "FacetDemo123!"},
		{"linnea", "Linnea Lindqvist", "member", "FacetDemo123!"},
	}

	memberIDs := make([]string, 0, len(members))
	for i, m := range members {
		existing, err := store.Queries.GetMemberByUsername(ctx, m.username)
		if err == nil {
			memberIDs = append(memberIDs, existing.ID)
			continue
		}
		hash, err := auth.HashPassword(m.password)
		if err != nil {
			return err
		}
		createdAt := now.AddDate(0, 0, -(200 - i*30)).Format(time.RFC3339Nano)
		created, err := store.Queries.CreateMember(ctx, sqlcdb.CreateMemberParams{
			ID:           auth.NewID("mem"),
			Username:     m.username,
			DisplayName:  m.display,
			PasswordHash: hash,
			Role:         m.role,
			CreatedAt:    createdAt,
			UpdatedAt:    createdAt,
		})
		if err != nil {
			return err
		}
		memberIDs = append(memberIDs, created.ID)
	}

	demoProfiles := []struct {
		name, nick, catID, desc string
		tags                    []string
		linkMemberIdx           int // -1 if unlinked
	}{
		{"Julian Reyes", "Jules", "cat_friends", "Always brings a pour-over kit on camping trips and somehow knows every shortcut in the city.", []string{"coffee", "navigator", "reliable"}, -1},
		{"Nadia Al-Mansoor", "Nads", "cat_classmates", "Finishes 48-hour hackathon projects in 12 hours and still makes time to help debug everyone else's build.", []string{"builder", "calm", "clutch"}, -1},
		{"Toby Gallagher", "T-Bone", "cat_friends", "Encyclopedic knowledge of obscure 90s sci-fi films and undefeated at Mario Kart.", []string{"cinema", "gamer", "chaotic-good"}, -1},
		{"Elena Rostova", "Eli", "cat_coworkers", "Runs the tightest design critiques in the studio without ever making anyone feel small.", []string{"design", "sharp", "mentor"}, -1},
		{"Kenji Watanabe", "Ken", "cat_legends", "Once fixed a broken taillight with duct tape and a spare flashlight mid-roadtrip.", []string{"fixer", "roadtrip", "resourceful"}, -1},
		{"Chloe Beaumont", "Chlo", "cat_friends", "Remembers everyone's birthday, coffee order, and favorite album.", []string{"thoughtful", "host", "music"}, -1},
		{"Rohan Deshmukh", "Ro", "cat_classmates", "Shows up five minutes late with pastries for the entire table.", []string{"baker", "optimist", "late-ish"}, -1},
		{"Freya Solberg", "Frey", "cat_acquaintances", "Quiet at first, then drops the sharpest one-liner of the entire evening.", []string{"deadpan", "observer", "art"}, -1},
		{"Mateo Silva", "Mat", "cat_coworkers", "Can explain distributed systems on a napkin and plays classical guitar after standup.", []string{"systems", "guitar", "patient"}, -1},
		{"Zara Okafor", "Z", "cat_legends", "Organized a 14-person mountain trip on a single spreadsheet with zero drama.", []string{"planner", "outdoors", "leader"}, -1},
		{"Marcus Vance", "Marc", "cat_friends", "Group member profile linked to Marcus's account (self-rating blocked).", []string{"member", "strategist"}, 1},
		{"Samira Haddad", "Sam", "cat_acquaintances", "New to the neighborhood photography walk group — unrated starter card.", []string{"photography", "new"}, -1},
	}

	rng := rand.New(rand.NewSource(42))
	tx, err := store.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	q := store.Queries.WithTx(tx)

	profileIDs := make([]string, 0, len(demoProfiles))
	for i, dp := range demoProfiles {
		id := auth.NewID("prf")
		createdAt := now.AddDate(0, 0, -(30 - i*2)).Format(time.RFC3339Nano)
		var linked sql.NullString
		if dp.linkMemberIdx >= 0 && dp.linkMemberIdx < len(memberIDs) {
			linked = sql.NullString{String: memberIDs[dp.linkMemberIdx], Valid: true}
		}
		_, err := q.CreateProfile(ctx, sqlcdb.CreateProfileParams{
			ID:                        id,
			DisplayName:               dp.name,
			Nickname:                  dp.nick,
			Gender:                    "unspecified",
			CategoryID:                sql.NullString{String: dp.catID, Valid: true},
			Description:               dp.desc,
			AvatarSeed:                fmt.Sprintf("demo-seed-%02d-%s", i, dp.nick),
			AvatarPath:                "",
			AvatarPermissionConfirmed: 0,
			LinkedMemberID:            linked,
			CreatedBy:                 memberIDs[i%len(memberIDs)],
			CreatedAt:                 createdAt,
			UpdatedAt:                 createdAt,
		})
		if err != nil {
			return err
		}
		_ = q.InitProfileStats(ctx, sqlcdb.InitProfileStatsParams{ProfileID: id, UpdatedAt: createdAt})
		for _, tname := range dp.tags {
			tag, err := q.GetOrCreateTag(ctx, sqlcdb.GetOrCreateTagParams{ID: auth.NewID("tag"), Name: tname, CreatedAt: createdAt})
			if err == nil {
				_ = q.AddProfileTag(ctx, sqlcdb.AddProfileTagParams{ProfileID: id, TagID: tag.ID})
			}
		}
		profileIDs = append(profileIDs, id)
	}

	sampleReviews := []string{
		"Always shows up when it counts and keeps the energy effortless.",
		"Way more capable than they let on — quietly carries every group plan.",
		"Consistent in every room, zero fake energy.",
		"Wildly entertaining stories, maybe slightly chaotic on schedule.",
		"One of the most grounded people in the extended circle.",
	}

	// Rate first 11 profiles (leave #12 unrated so empty/unrated UI states are visible!)
	for pi := 0; pi < len(profileIDs)-1; pi++ {
		pid := profileIDs[pi]
		baseL := 55 + rng.Intn(35)
		baseC := 55 + rng.Intn(35)
		baseR := 60 + rng.Intn(35)
		baseH := 50 + rng.Intn(40)
		baseN := 35 + rng.Intn(55)

		for mi, mid := range memberIDs {
			// Skip self-linked profile for Marcus
			if demoProfiles[pi].linkMemberIdx == mi {
				continue
			}
			// Leave a couple unrated for Aria so Home -> Unrated has cards!
			if mi == 0 && pi >= 8 {
				continue
			}

			clamp := func(v int) int64 {
				if v < 0 {
					return 0
				}
				if v > 100 {
					return 100
				}
				return int64(v)
			}

			// First rating at T-10d, then an edit at T-2d for first 3 profiles so history charts shine!
			t1 := now.AddDate(0, 0, -(12 - mi)).Format(time.RFC3339Nano)
			l1 := clamp(baseL + rng.Intn(17) - 8)
			c1 := clamp(baseC + rng.Intn(17) - 8)
			r1 := clamp(baseR + rng.Intn(17) - 8)
			h1 := clamp(baseH + rng.Intn(17) - 8)
			n1 := clamp(baseN + rng.Intn(17) - 8)
			anon := int64(0)
			if (pi+mi)%4 == 0 {
				anon = 1
			}

			ratID := auth.NewID("rat")
			_, err := q.InsertRating(ctx, sqlcdb.InsertRatingParams{
				ID: ratID, MemberID: mid, ProfileID: pid,
				Looks: l1, Competence: c1, RealScore: r1, Humble: h1, Normality: n1,
				IsAnonymous: anon, BlindModeUsed: 0, CreatedAt: t1, UpdatedAt: t1,
			})
			if err != nil {
				return err
			}
			_ = q.InsertScoreRevision(ctx, sqlcdb.InsertScoreRevisionParams{
				ID: auth.NewID("rev"), RatingID: ratID, MemberID: mid, ProfileID: pid, Action: "create",
				Looks: sql.NullInt64{Int64: l1, Valid: true}, Competence: sql.NullInt64{Int64: c1, Valid: true},
				RealScore: sql.NullInt64{Int64: r1, Valid: true}, Humble: sql.NullInt64{Int64: h1, Valid: true},
				Normality: sql.NullInt64{Int64: n1, Valid: true}, IsAnonymous: anon, CreatedAt: t1,
			})

			if pi < 3 && mi < 2 {
				t2 := now.AddDate(0, 0, -(3 - mi)).Format(time.RFC3339Nano)
				l2 := clamp(int(l1) + 4)
				c2 := clamp(int(c1) + 3)
				_, _ = q.UpdateRatingWithVersion(ctx, sqlcdb.UpdateRatingWithVersionParams{
					Looks: l2, Competence: c2, RealScore: r1, Humble: h1, Normality: n1,
					IsAnonymous: anon, BlindModeUsed: 0, UpdatedAt: t2, ID: ratID, MemberID: mid, Version: 1,
				})
				_ = q.InsertScoreRevision(ctx, sqlcdb.InsertScoreRevisionParams{
					ID: auth.NewID("rev"), RatingID: ratID, MemberID: mid, ProfileID: pid, Action: "update",
					Looks: sql.NullInt64{Int64: l2, Valid: true}, Competence: sql.NullInt64{Int64: c2, Valid: true},
					RealScore: sql.NullInt64{Int64: r1, Valid: true}, Humble: sql.NullInt64{Int64: h1, Valid: true},
					Normality: sql.NullInt64{Int64: n1, Valid: true}, IsAnonymous: anon, CreatedAt: t2,
				})
			}

			if (pi+mi)%2 == 0 {
				_, _ = q.UpsertReview(ctx, sqlcdb.UpsertReviewParams{
					ID: auth.NewID("rvw"), RatingID: ratID, MemberID: mid, ProfileID: pid,
					Body: sampleReviews[(pi+mi)%len(sampleReviews)], IsAnonymous: anon,
					CreatedAt: t1, UpdatedAt: t1,
				})
			}
		}

		// Add discussion comments on first 4 profiles
		if pi < 4 {
			_, _ = q.CreateComment(ctx, sqlcdb.CreateCommentParams{
				ID: auth.NewID("cmt"), ProfileID: pid, MemberID: memberIDs[1],
				Body: "Can confirm — genuinely one of the easiest people to collaborate with.", IsAnonymous: 0,
				CreatedAt: now.AddDate(0, 0, -2).Format(time.RFC3339Nano),
				UpdatedAt: now.AddDate(0, 0, -2).Format(time.RFC3339Nano),
			})
			_, _ = q.CreateComment(ctx, sqlcdb.CreateCommentParams{
				ID: auth.NewID("cmt"), ProfileID: pid, MemberID: memberIDs[2],
				Body: "Normality score definitely deserves a group debate over dinner.", IsAnonymous: 1,
				CreatedAt: now.AddDate(0, 0, -1).Format(time.RFC3339Nano),
				UpdatedAt: now.AddDate(0, 0, -1).Format(time.RFC3339Nano),
			})
		}

		_ = q.RecomputeProfileStats(ctx, sqlcdb.RecomputeProfileStatsParams{
			ProfileID: pid,
			UpdatedAt: now.Format(time.RFC3339Nano),
		})
	}

	// Seed a few personal tier placements for Aria
	tierOrder := []struct {
		idx  int
		tier string
		pos  int64
	}{
		{0, "S", 0}, {1, "S", 1}, {3, "A", 0}, {9, "A", 1}, {2, "B", 0}, {5, "B", 1}, {6, "C", 0},
	}
	for _, tp := range tierOrder {
		_ = q.UpsertTierPlacement(ctx, sqlcdb.UpsertTierPlacementParams{
			MemberID: memberIDs[0], ProfileID: profileIDs[tp.idx],
			Tier: tp.tier, Position: tp.pos, UpdatedAt: now.Format(time.RFC3339Nano),
		})
	}

	return tx.Commit()
}

// SeedPerf generates N synthetic fictional profiles (e.g. 5,000) and realistic ratings for performance testing.
func SeedPerf(ctx context.Context, store *db.Store, count int) error {
	now := time.Now().UTC()
	var creatorID string
	err := store.DB.QueryRowContext(ctx, `SELECT id FROM members ORDER BY created_at ASC LIMIT 1`).Scan(&creatorID)
	if err != nil {
		// Create a perf admin if DB is empty
		hash, err := auth.HashPassword("PerfAdmin123!")
		if err != nil {
			return err
		}
		m, err := store.Queries.CreateMember(ctx, sqlcdb.CreateMemberParams{
			ID: auth.NewID("mem"), Username: "perfadmin", DisplayName: "Perf Admin",
			PasswordHash: hash, Role: "admin",
			CreatedAt: now.Format(time.RFC3339Nano), UpdatedAt: now.Format(time.RFC3339Nano),
		})
		if err != nil {
			return err
		}
		creatorID = m.ID
	}

	// Ensure up to 9 synthetic members exist for multi-session load testing
	memberIDs := []string{creatorID}
	hash, _ := auth.HashPassword("PerfMember123!")
	for i := 2; i <= 9; i++ {
		uname := fmt.Sprintf("perfuser%d", i)
		if existing, err := store.Queries.GetMemberByUsername(ctx, uname); err == nil {
			memberIDs = append(memberIDs, existing.ID)
			continue
		}
		m, err := store.Queries.CreateMember(ctx, sqlcdb.CreateMemberParams{
			ID: auth.NewID("mem"), Username: uname, DisplayName: fmt.Sprintf("Perf Member %d", i),
			PasswordHash: hash, Role: "member",
			CreatedAt: now.Format(time.RFC3339Nano), UpdatedAt: now.Format(time.RFC3339Nano),
		})
		if err == nil {
			memberIDs = append(memberIDs, m.ID)
		}
	}

	cats := []string{"cat_friends", "cat_classmates", "cat_coworkers", "cat_acquaintances", "cat_legends"}
	firstNames := []string{"Avery", "Blake", "Cameron", "Dakota", "Emery", "Finley", "Harper", "Jordan", "Kai", "Logan", "Morgan", "Parker", "Quinn", "Reese", "Rowan", "Sage", "Skyler", "Taylor"}
	lastNames := []string{"Adams", "Brooks", "Clark", "Diaz", "Ellis", "Foster", "Grant", "Hayes", "Ivory", "Jensen", "Keller", "Lane", "Mercer", "Nolan", "Ortega", "Price", "Reed", "Stone"}

	rng := rand.New(rand.NewSource(99))
	tx, err := store.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	stmtProf, err := tx.PrepareContext(ctx, `
		INSERT INTO profiles (id, display_name, nickname, category_id, description, avatar_seed, avatar_path, avatar_permission_confirmed, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, '', 0, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmtProf.Close()

	stmtRat, err := tx.PrepareContext(ctx, `
		INSERT INTO ratings (id, member_id, profile_id, looks, competence, real_score, humble, normality, is_anonymous, blind_mode_used, version, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmtRat.Close()

	stmtStats, err := tx.PrepareContext(ctx, `
		INSERT INTO profile_stats (profile_id, rating_count, looks_avg, competence_avg, real_avg, humble_avg, normality_avg, last_rated_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`)
	if err != nil {
		return err
	}
	defer stmtStats.Close()

	for i := 0; i < count; i++ {
		pid := fmt.Sprintf("prf_synth_%05d", i)
		fn := firstNames[i%len(firstNames)]
		ln := lastNames[(i/len(firstNames))%len(lastNames)]
		dn := fmt.Sprintf("%s %s #%d", fn, ln, i+1)
		nick := fmt.Sprintf("%s%d", fn[:3], i+1)
		cat := cats[i%len(cats)]
		ts := now.Add(-time.Duration(i) * time.Minute).Format(time.RFC3339Nano)

		if _, err := stmtProf.ExecContext(ctx, pid, dn, nick, cat, "Synthetic profile for scale testing.", pid, memberIDs[i%len(memberIDs)], ts, ts); err != nil {
			return err
		}

		// Give ~70% of profiles 1-4 ratings so leaderboards, filters, and unrated queries all have rich distributions
		numRatings := 0
		if i%10 < 7 {
			numRatings = 1 + (i % 4)
		}
		if numRatings == 0 {
			if _, err := stmtStats.ExecContext(ctx, pid, 0, nil, nil, nil, nil, nil, nil, ts); err != nil {
				return err
			}
			continue
		}
		var sl, sc, sr, sh, sn float64
		for rIdx := 0; rIdx < numRatings; rIdx++ {
			mid := memberIDs[(i+rIdx)%len(memberIDs)]
			l := rng.Intn(101)
			c := rng.Intn(101)
			r := rng.Intn(101)
			h := rng.Intn(101)
			n := rng.Intn(101)
			sl += float64(l)
			sc += float64(c)
			sr += float64(r)
			sh += float64(h)
			sn += float64(n)
			if _, err := stmtRat.ExecContext(ctx, fmt.Sprintf("rat_s_%05d_%d", i, rIdx), mid, pid, l, c, r, h, n, rIdx%2, ts, ts); err != nil {
				return err
			}
		}
		f := float64(numRatings)
		if _, err := stmtStats.ExecContext(ctx, pid, numRatings, sl/f, sc/f, sr/f, sh/f, sn/f, ts, ts); err != nil {
			return err
		}
	}

	return tx.Commit()
}
