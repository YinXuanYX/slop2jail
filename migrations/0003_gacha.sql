-- FACET Gacha system: miHoYo-style pity state, wish history, and personal collection/constellations.

CREATE TABLE IF NOT EXISTS gacha_pity_state (
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    banner_key TEXT NOT NULL CHECK (banner_key IN ('featured', 'standard')),
    pity_5 INTEGER NOT NULL DEFAULT 0 CHECK (pity_5 >= 0 AND pity_5 <= 90),
    pity_4 INTEGER NOT NULL DEFAULT 0 CHECK (pity_4 >= 0 AND pity_4 <= 10),
    guaranteed_5 INTEGER NOT NULL DEFAULT 0 CHECK (guaranteed_5 IN (0, 1)),
    guaranteed_4 INTEGER NOT NULL DEFAULT 0 CHECK (guaranteed_4 IN (0, 1)),
    total_pulls INTEGER NOT NULL DEFAULT 0,
    total_5_stars INTEGER NOT NULL DEFAULT 0,
    total_4_stars INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (member_id, banner_key)
);

CREATE TABLE IF NOT EXISTS gacha_pulls (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    banner_key TEXT NOT NULL CHECK (banner_key IN ('featured', 'standard')),
    batch_id TEXT NOT NULL,
    rarity INTEGER NOT NULL CHECK (rarity IN (3, 4, 5)),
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

CREATE INDEX IF NOT EXISTS idx_gacha_pulls_member_created ON gacha_pulls(member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gacha_pulls_member_banner ON gacha_pulls(member_id, banner_key, created_at DESC);

CREATE TABLE IF NOT EXISTS gacha_collection (
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    copies INTEGER NOT NULL DEFAULT 1 CHECK (copies >= 1),
    highest_rarity INTEGER NOT NULL DEFAULT 4 CHECK (highest_rarity IN (4, 5)),
    first_pulled_at TEXT NOT NULL,
    last_pulled_at TEXT NOT NULL,
    PRIMARY KEY (member_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_gacha_collection_member ON gacha_collection(member_id, highest_rarity DESC, copies DESC);
