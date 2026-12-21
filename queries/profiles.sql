-- name: ListCategories :many
SELECT id, name, color, created_at FROM categories ORDER BY name COLLATE NOCASE ASC;

-- name: GetCategoryByName :one
SELECT id, name, color, created_at FROM categories WHERE name = ? COLLATE NOCASE;

-- name: CreateCategory :one
INSERT INTO categories (id, name, color, created_at)
VALUES (?, ?, ?, ?)
RETURNING id, name, color, created_at;

-- name: GetOrCreateTag :one
INSERT INTO tags (id, name, created_at)
VALUES (?, ?, ?)
ON CONFLICT(name) DO UPDATE SET name = tags.name
RETURNING id, name, created_at;

-- name: ListTags :many
SELECT id, name, created_at FROM tags ORDER BY name COLLATE NOCASE ASC;

-- name: AddProfileTag :exec
INSERT OR IGNORE INTO profile_tags (profile_id, tag_id) VALUES (?, ?);

-- name: ClearProfileTags :exec
DELETE FROM profile_tags WHERE profile_id = ?;

-- name: ListProfileTags :many
SELECT t.id, t.name
FROM tags t
JOIN profile_tags pt ON pt.tag_id = t.id
WHERE pt.profile_id = ?
ORDER BY t.name COLLATE NOCASE ASC;

-- name: CreateProfile :one
INSERT INTO profiles (
    id, display_name, nickname, category_id, description,
    avatar_seed, avatar_path, avatar_permission_confirmed,
    linked_member_id, created_by, created_at, updated_at, gender
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING id, display_name, nickname, category_id, description,
          avatar_seed, avatar_path, avatar_permission_confirmed,
          linked_member_id, created_by, deleted_at, created_at, updated_at, gender;

-- name: InitProfileStats :exec
INSERT OR IGNORE INTO profile_stats (profile_id, rating_count, updated_at)
VALUES (?, 0, ?);

-- name: GetProfileByID :one
SELECT p.id, p.display_name, p.nickname, p.category_id, COALESCE(c.name, '') AS category_name,
       COALESCE(c.color, '#B29AFF') AS category_color,
       p.description, p.avatar_seed, p.avatar_path, p.avatar_permission_confirmed,
       p.linked_member_id, p.created_by, m.display_name AS creator_name,
       p.deleted_at, p.created_at, p.updated_at,
       COALESCE(ps.rating_count, 0) AS rating_count,
       ps.looks_avg, ps.competence_avg, ps.real_avg, ps.humble_avg, ps.normality_avg,
       ps.last_rated_at, p.gender
FROM profiles p
JOIN members m ON m.id = p.created_by
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN profile_stats ps ON ps.profile_id = p.id
WHERE p.id = ? AND p.deleted_at IS NULL;

-- name: UpdateProfile :one
UPDATE profiles
SET display_name = ?, nickname = ?, category_id = ?, description = ?, updated_at = ?, gender = COALESCE(sqlc.narg(gender), gender)
WHERE id = ? AND deleted_at IS NULL
RETURNING id, display_name, nickname, category_id, description,
          avatar_seed, avatar_path, avatar_permission_confirmed,
          linked_member_id, created_by, deleted_at, created_at, updated_at, gender;

-- name: UpdateProfileAvatar :exec
UPDATE profiles
SET avatar_path = ?, avatar_permission_confirmed = ?, updated_at = ?
WHERE id = ? AND deleted_at IS NULL;

-- name: LinkProfileToMember :exec
UPDATE profiles SET linked_member_id = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL;

-- name: UnlinkMemberProfiles :exec
UPDATE profiles SET linked_member_id = NULL, updated_at = ? WHERE linked_member_id = ?;

-- name: SoftDeleteProfile :exec
UPDATE profiles SET deleted_at = ?, linked_member_id = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NULL;

-- name: SearchSimilarProfiles :many
SELECT p.id, p.display_name, p.nickname, p.gender, COALESCE(c.name, '') AS category_name,
       p.avatar_seed, p.avatar_path, COALESCE(ps.rating_count, 0) AS rating_count
FROM profiles p
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN profile_stats ps ON ps.profile_id = p.id
WHERE p.deleted_at IS NULL
  AND (
    p.display_name LIKE sqlc.arg(pattern) COLLATE NOCASE
    OR p.nickname LIKE sqlc.arg(pattern) COLLATE NOCASE
  )
ORDER BY
  length(p.display_name) ASC,
  COALESCE(ps.rating_count, 0) DESC,
  p.display_name COLLATE NOCASE ASC
LIMIT 8;

-- name: CountActiveProfiles :one
SELECT COUNT(*) AS count FROM profiles WHERE deleted_at IS NULL;

-- name: CountProfilesCreatedBy :one
SELECT COUNT(*) AS count FROM profiles WHERE created_by = ? AND deleted_at IS NULL;
