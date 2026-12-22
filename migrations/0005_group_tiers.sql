-- One tier list shared by the whole group.
-- tier_placements held each member's private list, so its rows stay where they are and are never copied here.
CREATE TABLE IF NOT EXISTS group_tiers (
    profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    tier TEXT NOT NULL CHECK (tier IN ('S', 'A', 'B', 'C', 'D', 'F')),
    position INTEGER NOT NULL
);
