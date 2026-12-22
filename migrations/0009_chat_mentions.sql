-- Who each chat message tags with "@username". seen turns 1 once the tagged member has had it on screen.
CREATE TABLE IF NOT EXISTS chat_mentions (
    message_id INTEGER NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    seen INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0, 1)),
    PRIMARY KEY (message_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_mentions_unseen ON chat_mentions(member_id, message_id) WHERE seen = 0;
