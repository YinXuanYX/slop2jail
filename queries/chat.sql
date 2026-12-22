-- name: ListChatMessages :many
SELECT cm.id, cm.member_id, cm.body, cm.created_at, m.display_name, m.username
FROM chat_messages cm
JOIN members m ON m.id = cm.member_id
WHERE cm.id < sqlc.arg(before_id)
ORDER BY cm.id DESC
LIMIT sqlc.arg(max_rows);

-- name: CreateChatMessage :one
INSERT INTO chat_messages (member_id, body, created_at)
VALUES (?, ?, ?)
RETURNING id, member_id, body, created_at;

-- name: GetChatMessage :one
SELECT id, member_id, body, created_at FROM chat_messages WHERE id = ?;

-- name: DeleteChatMessage :exec
DELETE FROM chat_messages WHERE id = ?;

-- name: CreateChatAttachment :exec
INSERT INTO chat_attachments (id, message_id, name, mime, size, width, height)
VALUES (?, ?, ?, ?, ?, ?, ?);

-- name: GetChatAttachment :one
SELECT id, message_id, name, mime, size, width, height FROM chat_attachments WHERE id = ?;

-- name: ListChatAttachments :many
SELECT id, message_id, name, mime, size, width, height
FROM chat_attachments
WHERE message_id IN (sqlc.slice(message_ids))
ORDER BY message_id, rowid;
