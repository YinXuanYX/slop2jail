-- reply_to has no foreign key on purpose: a reply outlives its original and then says that it was deleted.
-- Message ids are never reused, so it cannot come to point at another message.
ALTER TABLE chat_messages ADD COLUMN reply_to INTEGER;
ALTER TABLE chat_messages ADD COLUMN edited_at TEXT;

CREATE TABLE IF NOT EXISTS chat_reactions (
    message_id INTEGER NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    emoji TEXT NOT NULL,
    PRIMARY KEY (message_id, member_id, emoji)
);
