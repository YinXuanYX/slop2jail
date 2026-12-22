CREATE TABLE IF NOT EXISTS profile_portraits (
    profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    version TEXT NOT NULL UNIQUE,
    png BLOB NOT NULL
);
