-- FACET initial schema (SQLite, UTC RFC3339 timestamps)
-- Foreign keys must be enabled per connection via PRAGMA foreign_keys = ON.

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    note TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    created_by TEXT NOT NULL REFERENCES members(id),
    expires_at TEXT NOT NULL,
    used_at TEXT,
    used_by TEXT REFERENCES members(id),
    revoked_at TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_invitations_created_at ON invitations(created_at DESC);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    csrf_token TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_member_id ON sessions(member_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS member_preferences (
    member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
    theme TEXT NOT NULL DEFAULT 'charcoal' CHECK (theme IN ('charcoal', 'slate', 'graphite', 'daylight')),
    custom_accent TEXT NOT NULL DEFAULT '',
    motion_mode TEXT NOT NULL DEFAULT 'full' CHECK (motion_mode IN ('full', 'balanced', 'reduced')),
    default_blind_mode INTEGER NOT NULL DEFAULT 0 CHECK (default_blind_mode IN (0, 1)),
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color TEXT NOT NULL DEFAULT '#B29AFF',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    nickname TEXT NOT NULL DEFAULT '',
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    description TEXT NOT NULL DEFAULT '',
    avatar_seed TEXT NOT NULL,
    avatar_path TEXT NOT NULL DEFAULT '',
    avatar_permission_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (avatar_permission_confirmed IN (0, 1)),
    linked_member_id TEXT UNIQUE REFERENCES members(id) ON DELETE SET NULL,
    created_by TEXT NOT NULL REFERENCES members(id),
    deleted_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_active_created ON profiles(deleted_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_display_name ON profiles(display_name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_profiles_category_id ON profiles(category_id);
CREATE INDEX IF NOT EXISTS idx_profiles_created_by ON profiles(created_by);

CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profile_tags (
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (profile_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_profile_tags_tag_id ON profile_tags(tag_id);

-- Active ratings: strictly one active rating per (member_id, profile_id).
-- All five attributes are required integers in [0, 100].
CREATE TABLE IF NOT EXISTS ratings (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    looks INTEGER NOT NULL CHECK (typeof(looks) = 'integer' AND looks >= 0 AND looks <= 100),
    competence INTEGER NOT NULL CHECK (typeof(competence) = 'integer' AND competence >= 0 AND competence <= 100),
    real_score INTEGER NOT NULL CHECK (typeof(real_score) = 'integer' AND real_score >= 0 AND real_score <= 100),
    humble INTEGER NOT NULL CHECK (typeof(humble) = 'integer' AND humble >= 0 AND humble <= 100),
    normality INTEGER NOT NULL CHECK (typeof(normality) = 'integer' AND normality >= 0 AND normality <= 100),
    is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK (is_anonymous IN (0, 1)),
    blind_mode_used INTEGER NOT NULL DEFAULT 0 CHECK (blind_mode_used IN (0, 1)),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (member_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_ratings_profile_id ON ratings(profile_id);
CREATE INDEX IF NOT EXISTS idx_ratings_member_id ON ratings(member_id);
CREATE INDEX IF NOT EXISTS idx_ratings_updated_at ON ratings(updated_at DESC);

-- Transactionally maintained per-profile attribute aggregates (never an overall total/average).
CREATE TABLE IF NOT EXISTS profile_stats (
    profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    rating_count INTEGER NOT NULL DEFAULT 0,
    looks_avg REAL,
    competence_avg REAL,
    real_avg REAL,
    humble_avg REAL,
    normality_avg REAL,
    last_rated_at TEXT,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profile_stats_count ON profile_stats(rating_count DESC);
CREATE INDEX IF NOT EXISTS idx_profile_stats_looks ON profile_stats(looks_avg DESC);
CREATE INDEX IF NOT EXISTS idx_profile_stats_competence ON profile_stats(competence_avg DESC);
CREATE INDEX IF NOT EXISTS idx_profile_stats_real ON profile_stats(real_avg DESC);
CREATE INDEX IF NOT EXISTS idx_profile_stats_humble ON profile_stats(humble_avg DESC);
CREATE INDEX IF NOT EXISTS idx_profile_stats_normality ON profile_stats(normality_avg DESC);

-- Immutable history of score creations, updates, and deletions.
CREATE TABLE IF NOT EXISTS score_revisions (
    id TEXT PRIMARY KEY,
    rating_id TEXT NOT NULL,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete')),
    looks INTEGER CHECK (looks IS NULL OR (typeof(looks) = 'integer' AND looks >= 0 AND looks <= 100)),
    competence INTEGER CHECK (competence IS NULL OR (typeof(competence) = 'integer' AND competence >= 0 AND competence <= 100)),
    real_score INTEGER CHECK (real_score IS NULL OR (typeof(real_score) = 'integer' AND real_score >= 0 AND real_score <= 100)),
    humble INTEGER CHECK (humble IS NULL OR (typeof(humble) = 'integer' AND humble >= 0 AND humble <= 100)),
    normality INTEGER CHECK (normality IS NULL OR (typeof(normality) = 'integer' AND normality >= 0 AND normality <= 100)),
    is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK (is_anonymous IN (0, 1)),
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_score_revisions_profile_created ON score_revisions(profile_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_score_revisions_member ON score_revisions(member_id, created_at DESC);

-- Optional written review attached 1-to-1 with an active rating.
CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    rating_id TEXT NOT NULL UNIQUE REFERENCES ratings(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK (is_anonymous IN (0, 1)),
    moderated_removed INTEGER NOT NULL DEFAULT 0 CHECK (moderated_removed IN (0, 1)),
    moderated_reason TEXT NOT NULL DEFAULT '',
    moderated_by TEXT REFERENCES members(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reviews_profile_created ON reviews(profile_id, created_at DESC);

-- Separate discussion thread per profile.
CREATE TABLE IF NOT EXISTS discussion_comments (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK (is_anonymous IN (0, 1)),
    moderated_removed INTEGER NOT NULL DEFAULT 0 CHECK (moderated_removed IN (0, 1)),
    moderated_reason TEXT NOT NULL DEFAULT '',
    moderated_by TEXT REFERENCES members(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comments_profile_created ON discussion_comments(profile_id, created_at ASC);

-- Moderation reports & profile removal requests.
CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('profile', 'review', 'comment', 'profile_removal')),
    target_id TEXT NOT NULL,
    profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    resolution_note TEXT NOT NULL DEFAULT '',
    resolved_by TEXT REFERENCES members(id),
    resolved_at TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports(status, created_at DESC);

-- Private personal tier list placements (S/A/B/C/D/F).
CREATE TABLE IF NOT EXISTS tier_placements (
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    tier TEXT NOT NULL CHECK (tier IN ('S', 'A', 'B', 'C', 'D', 'F')),
    position INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (member_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_tier_placements_member_tier ON tier_placements(member_id, tier, position ASC);

-- Configurable achievements & positive profile badges.
CREATE TABLE IF NOT EXISTS achievement_definitions (
    key TEXT PRIMARY KEY,
    scope TEXT NOT NULL CHECK (scope IN ('member', 'profile')),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    rule_type TEXT NOT NULL,
    threshold INTEGER NOT NULL DEFAULT 1,
    min_sample_size INTEGER NOT NULL DEFAULT 0,
    icon TEXT NOT NULL DEFAULT 'award',
    gated_by_formula INTEGER NOT NULL DEFAULT 0 CHECK (gated_by_formula IN (0, 1)),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    updated_at TEXT NOT NULL
);

-- Historical ranking snapshots per individual attribute (never overall).
CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
    id TEXT PRIMARY KEY,
    attribute TEXT NOT NULL CHECK (attribute IN ('looks', 'competence', 'real', 'humble', 'normality')),
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    mean_score REAL NOT NULL,
    rating_count INTEGER NOT NULL,
    captured_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lb_snapshots_attr_time ON leaderboard_snapshots(attribute, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_lb_snapshots_profile_attr ON leaderboard_snapshots(profile_id, attribute, captured_at ASC);
