ALTER TABLE profiles ADD COLUMN gender TEXT NOT NULL DEFAULT 'unspecified'
    CHECK (gender IN ('unspecified', 'male', 'female', 'nonbinary', 'other'));

CREATE INDEX IF NOT EXISTS idx_profiles_gender ON profiles(gender);
