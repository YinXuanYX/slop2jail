-- name: GetSetting :one
SELECT key, value, updated_at FROM app_settings WHERE key = ?;

-- name: ListSettings :many
SELECT key, value, updated_at FROM app_settings ORDER BY key ASC;

-- name: UpsertSetting :exec
INSERT INTO app_settings (key, value, updated_at)
VALUES (?, ?, ?)
ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;

-- name: CreateMember :one
INSERT INTO members (id, username, display_name, password_hash, role, is_active, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, 1, ?, ?)
RETURNING id, username, display_name, password_hash, role, is_active, created_at, updated_at;

-- name: GetMemberByID :one
SELECT id, username, display_name, password_hash, role, is_active, created_at, updated_at
FROM members WHERE id = ?;

-- name: GetMemberByUsername :one
SELECT id, username, display_name, password_hash, role, is_active, created_at, updated_at
FROM members WHERE username = ? COLLATE NOCASE;

-- name: ListMembers :many
SELECT m.id, m.username, m.display_name, m.role, m.is_active, m.created_at, m.updated_at,
       COALESCE(p.id, '') AS linked_profile_id,
       COALESCE(p.display_name, '') AS linked_profile_name
FROM members m
LEFT JOIN profiles p ON p.linked_member_id = m.id AND p.deleted_at IS NULL
ORDER BY m.created_at ASC;

-- name: CountActiveMembers :one
SELECT COUNT(*) AS count FROM members WHERE is_active = 1;

-- name: UpdateMemberStatus :exec
UPDATE members SET is_active = ?, updated_at = ? WHERE id = ?;

-- name: UpdateMemberRole :exec
UPDATE members SET role = ?, updated_at = ? WHERE id = ?;

-- name: UpdateMemberDisplayName :exec
UPDATE members SET display_name = ?, updated_at = ? WHERE id = ?;

-- name: UpdateMemberPassword :exec
UPDATE members SET password_hash = ?, updated_at = ? WHERE id = ?;

-- name: CreateInvitation :one
INSERT INTO invitations (id, token_hash, note, role, created_by, expires_at, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
RETURNING id, token_hash, note, role, created_by, expires_at, used_at, used_by, revoked_at, created_at;

-- name: GetInvitationByTokenHash :one
SELECT id, token_hash, note, role, created_by, expires_at, used_at, used_by, revoked_at, created_at
FROM invitations WHERE token_hash = ?;

-- name: GetInvitationByID :one
SELECT id, token_hash, note, role, created_by, expires_at, used_at, used_by, revoked_at, created_at
FROM invitations WHERE id = ?;

-- name: ListInvitations :many
SELECT i.id, i.note, i.role, i.created_by, i.expires_at, i.used_at, i.used_by, i.revoked_at, i.created_at,
       c.display_name AS creator_name,
       COALESCE(u.display_name, '') AS used_by_name
FROM invitations i
JOIN members c ON c.id = i.created_by
LEFT JOIN members u ON u.id = i.used_by
ORDER BY i.created_at DESC;

-- name: MarkInvitationUsed :execrows
UPDATE invitations
SET used_at = ?, used_by = ?
WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?;

-- name: RevokeInvitation :exec
UPDATE invitations SET revoked_at = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL;

-- name: CreateSession :one
INSERT INTO sessions (id, member_id, token_hash, csrf_token, user_agent, expires_at, created_at, last_seen_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
RETURNING id, member_id, token_hash, csrf_token, user_agent, expires_at, revoked_at, created_at, last_seen_at;

-- name: GetActiveSessionByTokenHash :one
SELECT s.id, s.member_id, s.token_hash, s.csrf_token, s.user_agent, s.expires_at, s.revoked_at, s.created_at, s.last_seen_at,
       m.username, m.display_name, m.role, m.is_active
FROM sessions s
JOIN members m ON m.id = s.member_id
WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND m.is_active = 1;

-- name: TouchSession :exec
UPDATE sessions SET last_seen_at = ? WHERE id = ?;

-- name: RevokeSession :exec
UPDATE sessions SET revoked_at = ? WHERE id = ?;

-- name: RevokeMemberSessions :exec
UPDATE sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL;

-- name: GetMemberPreferences :one
SELECT member_id, theme, custom_accent, motion_mode, default_blind_mode, updated_at
FROM member_preferences WHERE member_id = ?;

-- name: UpsertMemberPreferences :one
INSERT INTO member_preferences (member_id, theme, custom_accent, motion_mode, default_blind_mode, updated_at)
VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT(member_id) DO UPDATE SET
    theme = excluded.theme,
    custom_accent = excluded.custom_accent,
    motion_mode = excluded.motion_mode,
    default_blind_mode = excluded.default_blind_mode,
    updated_at = excluded.updated_at
RETURNING member_id, theme, custom_accent, motion_mode, default_blind_mode, updated_at;
