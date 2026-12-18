package badges

import (
	"context"
	"database/sql"
	"math"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
)

type MemberAchievement struct {
	Key            string `json:"key"`
	Title          string `json:"title"`
	Description    string `json:"description"`
	RuleType       string `json:"ruleType"`
	Threshold      int64  `json:"threshold"`
	MinSampleSize  int64  `json:"minSampleSize"`
	Icon           string `json:"icon"`
	Progress       int64  `json:"progress"`
	Unlocked       bool   `json:"unlocked"`
	GatedByFormula bool   `json:"gatedByFormula"`
}

type ProfileBadge struct {
	Key            string `json:"key"`
	Title          string `json:"title"`
	Description    string `json:"description"`
	RuleType       string `json:"ruleType"`
	MinSampleSize  int64  `json:"minSampleSize"`
	Icon           string `json:"icon"`
	Earned         bool   `json:"earned"`
	GatedByFormula bool   `json:"gatedByFormula"`
	Summary        string `json:"summary"`
}

func EvaluateMemberAchievements(ctx context.Context, db *sql.DB, q *sqlcdb.Queries, memberID string) ([]MemberAchievement, error) {
	defs, err := q.ListAchievementDefinitions(ctx)
	if err != nil {
		return nil, err
	}
	member, err := q.GetMemberByID(ctx, memberID)
	if err != nil {
		return nil, err
	}

	distinctRated, err := q.CountDistinctRatedProfilesByMember(ctx, memberID)
	if err != nil {
		return nil, err
	}
	profilesAdded, err := q.CountProfilesCreatedBy(ctx, memberID)
	if err != nil {
		return nil, err
	}
	eligibleCount, err := q.CountEligibleProfilesForMember(ctx, sql.NullString{String: memberID, Valid: true})
	if err != nil {
		return nil, err
	}

	tenureDays := int64(0)
	if t, err := time.Parse(time.RFC3339Nano, member.CreatedAt); err == nil {
		tenureDays = int64(time.Since(t).Hours() / 24)
		if tenureDays < 0 {
			tenureDays = 0
		}
	}

	var out []MemberAchievement
	for _, d := range defs {
		if d.Scope != "member" || d.Enabled == 0 {
			continue
		}
		item := MemberAchievement{
			Key:            d.Key,
			Title:          d.Title,
			Description:    d.Description,
			RuleType:       d.RuleType,
			Threshold:      d.Threshold,
			MinSampleSize:  d.MinSampleSize,
			Icon:           d.Icon,
			GatedByFormula: d.GatedByFormula == 1,
		}
		if item.GatedByFormula {
			item.Unlocked = false
			out = append(out, item)
			continue
		}

		switch d.RuleType {
		case "distinct_rated":
			item.Progress = distinctRated
			item.Unlocked = distinctRated >= d.Threshold
		case "profiles_added":
			item.Progress = profilesAdded
			item.Unlocked = profilesAdded >= d.Threshold
		case "all_eligible_rated":
			item.Progress = distinctRated
			item.Threshold = eligibleCount
			item.Unlocked = eligibleCount >= d.MinSampleSize && eligibleCount > 0 && distinctRated >= eligibleCount
		case "tenure_days":
			item.Progress = tenureDays
			item.Unlocked = tenureDays >= d.Threshold && distinctRated >= d.MinSampleSize
		}
		out = append(out, item)
	}
	return out, nil
}

func EvaluateProfileBadges(ctx context.Context, db *sql.DB, q *sqlcdb.Queries, profileID string, trendDays int) ([]ProfileBadge, error) {
	defs, err := q.ListAchievementDefinitions(ctx)
	if err != nil {
		return nil, err
	}

	ratings, err := q.ListRatingsForProfile(ctx, profileID)
	if err != nil {
		return nil, err
	}
	ratingCount := int64(len(ratings))

	var discussionCount int64
	_ = db.QueryRowContext(ctx, `
		SELECT
			(SELECT COUNT(*) FROM reviews WHERE profile_id = ? AND moderated_removed = 0 AND trim(body) != '') +
			(SELECT COUNT(*) FROM discussion_comments WHERE profile_id = ? AND moderated_removed = 0)
	`, profileID, profileID).Scan(&discussionCount)

	var maxDiscussionCount int64
	_ = db.QueryRowContext(ctx, `
		SELECT COALESCE(MAX(cnt), 0) FROM (
			SELECT p.id,
				(SELECT COUNT(*) FROM reviews rv WHERE rv.profile_id = p.id AND rv.moderated_removed = 0 AND trim(rv.body) != '') +
				(SELECT COUNT(*) FROM discussion_comments dc WHERE dc.profile_id = p.id AND dc.moderated_removed = 0) AS cnt
			FROM profiles p WHERE p.deleted_at IS NULL
		)
	`).Scan(&maxDiscussionCount)

	since := time.Now().UTC().AddDate(0, 0, -trendDays).Format(time.RFC3339Nano)
	var recentRaters int64
	_ = db.QueryRowContext(ctx, `
		SELECT COUNT(DISTINCT member_id)
		FROM score_revisions
		WHERE profile_id = ? AND action IN ('create', 'update') AND created_at >= ?
	`, profileID, since).Scan(&recentRaters)

	activeMembers, err := q.CountActiveMembers(ctx)
	if err != nil {
		activeMembers = 1
	}

	avgStdDev := computeAvgAttributeStdDev(ratings)

	var out []ProfileBadge
	for _, d := range defs {
		if d.Scope != "profile" || d.Enabled == 0 {
			continue
		}
		b := ProfileBadge{
			Key:            d.Key,
			Title:          d.Title,
			Description:    d.Description,
			RuleType:       d.RuleType,
			MinSampleSize:  d.MinSampleSize,
			Icon:           d.Icon,
			GatedByFormula: d.GatedByFormula == 1,
		}
		if b.GatedByFormula {
			b.Earned = false
			b.Summary = "Disabled until overall scoring formula is approved"
			out = append(out, b)
			continue
		}

		switch d.RuleType {
		case "most_discussed":
			if discussionCount >= d.MinSampleSize && discussionCount >= maxDiscussionCount && maxDiscussionCount > 0 {
				b.Earned = true
				b.Summary = "Leads discussion & review activity"
			} else {
				b.Summary = "Requires top discussion count (min 3 entries)"
			}
		case "consistent":
			if ratingCount >= d.MinSampleSize && avgStdDev <= float64(d.Threshold) {
				b.Earned = true
				b.Summary = "High rater agreement across all five attributes"
			} else {
				b.Summary = "Requires low spread across at least 3 raters"
			}
		case "spotlight":
			if recentRaters >= d.MinSampleSize && recentRaters >= d.Threshold {
				b.Earned = true
				b.Summary = "Active recent rating momentum"
			} else {
				b.Summary = "Requires recent distinct raters in trend window"
			}
		case "well_known":
			pct := 0.0
			if activeMembers > 0 {
				pct = (float64(ratingCount) / float64(activeMembers)) * 100.0
			}
			if ratingCount >= d.MinSampleSize && pct >= float64(d.Threshold) {
				b.Earned = true
				b.Summary = "Rated by at least half of active members"
			} else {
				b.Summary = "Requires ratings from at least half the group"
			}
		}
		out = append(out, b)
	}
	return out, nil
}

func computeAvgAttributeStdDev(ratings []sqlcdb.ListRatingsForProfileRow) float64 {
	if len(ratings) < 2 {
		return 999
	}
	n := float64(len(ratings))
	attrs := make([][]float64, 5)
	for i := range attrs {
		attrs[i] = make([]float64, 0, len(ratings))
	}
	for _, r := range ratings {
		attrs[0] = append(attrs[0], float64(r.Looks))
		attrs[1] = append(attrs[1], float64(r.Competence))
		attrs[2] = append(attrs[2], float64(r.RealScore))
		attrs[3] = append(attrs[3], float64(r.Humble))
		attrs[4] = append(attrs[4], float64(r.Normality))
	}
	totalStd := 0.0
	for _, vals := range attrs {
		sum := 0.0
		for _, v := range vals {
			sum += v
		}
		mean := sum / n
		varSum := 0.0
		for _, v := range vals {
			diff := v - mean
			varSum += diff * diff
		}
		totalStd += math.Sqrt(varSum / n)
	}
	return totalStd / 5.0
}
