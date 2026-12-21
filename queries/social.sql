-- name: CreateComment :one
INSERT INTO discussion_comments (id, profile_id, member_id, body, is_anonymous, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
RETURNING id, profile_id, member_id, body, is_anonymous, moderated_removed, moderated_reason, moderated_by, created_at, updated_at;

-- name: GetCommentByID :one
SELECT id, profile_id, member_id, body, is_anonymous, moderated_removed, moderated_reason, moderated_by, created_at, updated_at
FROM discussion_comments WHERE id = ?;

-- name: UpdateComment :one
UPDATE discussion_comments
SET body = ?, is_anonymous = ?, updated_at = ?
WHERE id = ? AND member_id = ? AND moderated_removed = 0
RETURNING id, profile_id, member_id, body, is_anonymous, moderated_removed, moderated_reason, moderated_by, created_at, updated_at;

-- name: DeleteCommentByOwner :execrows
DELETE FROM discussion_comments WHERE id = ? AND member_id = ?;

-- name: ModerateRemoveComment :exec
UPDATE discussion_comments SET moderated_removed = 1, moderated_reason = ?, moderated_by = ?, updated_at = ? WHERE id = ?;

-- name: ListCommentsForProfile :many
SELECT dc.id, dc.profile_id, dc.member_id, dc.body, dc.is_anonymous,
       dc.moderated_removed, dc.moderated_reason, dc.created_at, dc.updated_at,
       m.display_name AS member_display_name, m.username AS member_username
FROM discussion_comments dc
JOIN members m ON m.id = dc.member_id
WHERE dc.profile_id = ?
ORDER BY dc.created_at ASC;

-- name: CreateReport :one
INSERT INTO reports (id, reporter_id, target_type, target_id, profile_id, reason, details, status, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)
RETURNING id, reporter_id, target_type, target_id, profile_id, reason, details, status, resolution_note, resolved_by, resolved_at, created_at;

-- name: ListReports :many
SELECT rp.id, rp.reporter_id, m.display_name AS reporter_name,
       rp.target_type, rp.target_id, rp.profile_id,
       COALESCE(p.display_name, '') AS profile_name,
       rp.reason, rp.details, rp.status, rp.resolution_note,
       rp.resolved_by, rp.resolved_at, rp.created_at
FROM reports rp
JOIN members m ON m.id = rp.reporter_id
LEFT JOIN profiles p ON p.id = rp.profile_id
ORDER BY CASE WHEN rp.status = 'open' THEN 0 ELSE 1 END, rp.created_at DESC;

-- name: ResolveReport :one
UPDATE reports
SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = ?
WHERE id = ?
RETURNING id, reporter_id, target_type, target_id, profile_id, reason, details, status, resolution_note, resolved_by, resolved_at, created_at;

-- name: ListTierPlacementsForMember :many
SELECT tp.member_id, tp.profile_id, tp.tier, tp.position, tp.updated_at,
       p.display_name, p.nickname, p.gender, p.avatar_seed, p.avatar_path,
       COALESCE(c.name, '') AS category_name,
       COALESCE(ps.rating_count, 0) AS rating_count
FROM tier_placements tp
JOIN profiles p ON p.id = tp.profile_id
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN profile_stats ps ON ps.profile_id = p.id
WHERE tp.member_id = ? AND p.deleted_at IS NULL
ORDER BY tp.tier ASC, tp.position ASC;

-- name: ClearTierPlacementsForMember :exec
DELETE FROM tier_placements WHERE member_id = ?;

-- name: UpsertTierPlacement :exec
INSERT INTO tier_placements (member_id, profile_id, tier, position, updated_at)
VALUES (?, ?, ?, ?, ?)
ON CONFLICT(member_id, profile_id) DO UPDATE SET
    tier = excluded.tier,
    position = excluded.position,
    updated_at = excluded.updated_at;

-- name: DeleteTierPlacement :exec
DELETE FROM tier_placements WHERE member_id = ? AND profile_id = ?;

-- name: ListAchievementDefinitions :many
SELECT key, scope, title, description, rule_type, threshold, min_sample_size, icon, gated_by_formula, enabled, updated_at
FROM achievement_definitions
ORDER BY scope ASC, threshold ASC, key ASC;

-- name: UpsertAchievementDefinition :exec
INSERT INTO achievement_definitions (
    key, scope, title, description, rule_type, threshold, min_sample_size, icon, gated_by_formula, enabled, updated_at
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(key) DO UPDATE SET
    title = excluded.title,
    description = excluded.description,
    threshold = excluded.threshold,
    min_sample_size = excluded.min_sample_size,
    enabled = excluded.enabled,
    updated_at = excluded.updated_at;

-- name: InsertLeaderboardSnapshot :exec
INSERT INTO leaderboard_snapshots (id, attribute, profile_id, rank, mean_score, rating_count, captured_at)
VALUES (?, ?, ?, ?, ?, ?, ?);
