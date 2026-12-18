-- name: GetRatingByMemberAndProfile :one
SELECT id, member_id, profile_id, looks, competence, real_score, humble, normality,
       is_anonymous, blind_mode_used, version, created_at, updated_at
FROM ratings
WHERE member_id = ? AND profile_id = ?;

-- name: InsertRating :one
INSERT INTO ratings (
    id, member_id, profile_id, looks, competence, real_score, humble, normality,
    is_anonymous, blind_mode_used, version, created_at, updated_at
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
RETURNING id, member_id, profile_id, looks, competence, real_score, humble, normality,
          is_anonymous, blind_mode_used, version, created_at, updated_at;

-- name: UpdateRatingWithVersion :one
UPDATE ratings
SET looks = ?, competence = ?, real_score = ?, humble = ?, normality = ?,
    is_anonymous = ?, blind_mode_used = ?, version = version + 1, updated_at = ?
WHERE id = ? AND member_id = ? AND version = ?
RETURNING id, member_id, profile_id, looks, competence, real_score, humble, normality,
          is_anonymous, blind_mode_used, version, created_at, updated_at;

-- name: DeleteRatingByMemberAndProfile :execrows
DELETE FROM ratings WHERE member_id = ? AND profile_id = ?;

-- name: InsertScoreRevision :exec
INSERT INTO score_revisions (
    id, rating_id, member_id, profile_id, action,
    looks, competence, real_score, humble, normality, is_anonymous, created_at
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: RecomputeProfileStats :exec
INSERT INTO profile_stats (
    profile_id, rating_count, looks_avg, competence_avg, real_avg, humble_avg, normality_avg,
    last_rated_at, updated_at
)
SELECT
    sqlc.arg(profile_id),
    COUNT(*),
    AVG(ratings.looks),
    AVG(ratings.competence),
    AVG(ratings.real_score),
    AVG(ratings.humble),
    AVG(ratings.normality),
    MAX(ratings.updated_at),
    sqlc.arg(updated_at)
FROM ratings
WHERE ratings.profile_id = sqlc.arg(profile_id)
ON CONFLICT(profile_id) DO UPDATE SET
    rating_count = excluded.rating_count,
    looks_avg = excluded.looks_avg,
    competence_avg = excluded.competence_avg,
    real_avg = excluded.real_avg,
    humble_avg = excluded.humble_avg,
    normality_avg = excluded.normality_avg,
    last_rated_at = excluded.last_rated_at,
    updated_at = excluded.updated_at;

-- name: ListRatingsForProfile :many
SELECT r.id, r.member_id, r.profile_id, r.looks, r.competence, r.real_score, r.humble, r.normality,
       r.is_anonymous, r.blind_mode_used, r.version, r.created_at, r.updated_at,
       m.display_name AS member_display_name, m.username AS member_username
FROM ratings r
JOIN members m ON m.id = r.member_id
WHERE r.profile_id = ?
ORDER BY r.updated_at DESC;

-- name: ListScoreRevisionsForProfile :many
SELECT sr.id, sr.rating_id, sr.member_id, sr.profile_id, sr.action,
       sr.looks, sr.competence, sr.real_score, sr.humble, sr.normality,
       sr.is_anonymous, sr.created_at,
       m.display_name AS member_display_name
FROM score_revisions sr
JOIN members m ON m.id = sr.member_id
WHERE sr.profile_id = ?
ORDER BY sr.created_at ASC;

-- name: CountDistinctRatedProfilesByMember :one
SELECT COUNT(DISTINCT r.profile_id) AS count
FROM ratings r
JOIN profiles p ON p.id = r.profile_id
WHERE r.member_id = ? AND p.deleted_at IS NULL;

-- name: CountEligibleProfilesForMember :one
SELECT COUNT(*) AS count
FROM profiles
WHERE deleted_at IS NULL AND (linked_member_id IS NULL OR linked_member_id != ?);

-- name: UpsertReview :one
INSERT INTO reviews (id, rating_id, member_id, profile_id, body, is_anonymous, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(rating_id) DO UPDATE SET
    body = excluded.body,
    is_anonymous = excluded.is_anonymous,
    moderated_removed = 0,
    moderated_reason = '',
    moderated_by = NULL,
    updated_at = excluded.updated_at
RETURNING id, rating_id, member_id, profile_id, body, is_anonymous, moderated_removed, moderated_reason, moderated_by, created_at, updated_at;

-- name: DeleteReviewByRatingID :exec
DELETE FROM reviews WHERE rating_id = ?;

-- name: GetReviewByID :one
SELECT id, rating_id, member_id, profile_id, body, is_anonymous, moderated_removed, moderated_reason, moderated_by, created_at, updated_at
FROM reviews WHERE id = ?;

-- name: ModerateRemoveReview :exec
UPDATE reviews SET moderated_removed = 1, moderated_reason = ?, moderated_by = ?, updated_at = ? WHERE id = ?;

-- name: ListReviewsForProfile :many
SELECT rv.id, rv.rating_id, rv.member_id, rv.profile_id, rv.body, rv.is_anonymous,
       rv.moderated_removed, rv.moderated_reason, rv.created_at, rv.updated_at,
       r.looks, r.competence, r.real_score, r.humble, r.normality,
       m.display_name AS member_display_name, m.username AS member_username
FROM reviews rv
JOIN ratings r ON r.id = rv.rating_id
JOIN members m ON m.id = rv.member_id
WHERE rv.profile_id = ?
ORDER BY rv.updated_at DESC;
