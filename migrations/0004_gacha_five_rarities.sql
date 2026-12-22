-- Expand gacha_pulls and gacha_collection rarity constraints from 3-5 / 4-5 to full 1-5 star rarities.
-- Preserves all existing pull history and collection rows cleanly.

CREATE TABLE gacha_pulls_new (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    banner_key TEXT NOT NULL CHECK (banner_key IN ('featured', 'standard')),
    batch_id TEXT NOT NULL,
    rarity INTEGER NOT NULL CHECK (rarity BETWEEN 1 AND 5),
    item_kind TEXT NOT NULL CHECK (item_kind IN ('profile', 'keepsake')),
    profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    keepsake_key TEXT NOT NULL DEFAULT '',
    item_name TEXT NOT NULL,
    overall_score REAL,
    is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
    was_guaranteed INTEGER NOT NULL DEFAULT 0 CHECK (was_guaranteed IN (0, 1)),
    constellation INTEGER NOT NULL DEFAULT 0,
    pity_5_at_pull INTEGER NOT NULL DEFAULT 0,
    pity_4_at_pull INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

INSERT INTO gacha_pulls_new (
    id, member_id, banner_key, batch_id, rarity, item_kind, profile_id, keepsake_key,
    item_name, overall_score, is_featured, was_guaranteed, constellation,
    pity_5_at_pull, pity_4_at_pull, created_at
)
SELECT
    id, member_id, banner_key, batch_id, rarity, item_kind, profile_id, keepsake_key,
    item_name, overall_score, is_featured, was_guaranteed, constellation,
    pity_5_at_pull, pity_4_at_pull, created_at
FROM gacha_pulls;

DROP TABLE gacha_pulls;
ALTER TABLE gacha_pulls_new RENAME TO gacha_pulls;

CREATE INDEX IF NOT EXISTS idx_gacha_pulls_member_created ON gacha_pulls(member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gacha_pulls_member_banner ON gacha_pulls(member_id, banner_key, created_at DESC);

CREATE TABLE gacha_collection_new (
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    copies INTEGER NOT NULL DEFAULT 1 CHECK (copies >= 1),
    highest_rarity INTEGER NOT NULL DEFAULT 1 CHECK (highest_rarity BETWEEN 1 AND 5),
    first_pulled_at TEXT NOT NULL,
    last_pulled_at TEXT NOT NULL,
    PRIMARY KEY (member_id, profile_id)
);

INSERT INTO gacha_collection_new (
    member_id, profile_id, copies, highest_rarity, first_pulled_at, last_pulled_at
)
SELECT
    member_id, profile_id, copies, highest_rarity, first_pulled_at, last_pulled_at
FROM gacha_collection;

DROP TABLE gacha_collection;
ALTER TABLE gacha_collection_new RENAME TO gacha_collection;

CREATE INDEX IF NOT EXISTS idx_gacha_collection_member ON gacha_collection(member_id, highest_rarity DESC, copies DESC);
