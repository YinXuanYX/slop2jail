package db

import (
	"context"
	"database/sql"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/YinXuanYX/slop2jail/migrations"
	_ "modernc.org/sqlite"
)

type Store struct {
	DB      *sql.DB
	Queries *sqlcdb.Queries
	Path    string
}

func Open(path string) (*Store, error) {
	if path != ":memory:" && !strings.HasPrefix(path, "file:") {
		dir := filepath.Dir(path)
		if dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o750); err != nil {
				return nil, fmt.Errorf("create db directory: %w", err)
			}
		}
	}

	dsn := path
	if path != ":memory:" && !strings.Contains(path, "?") {
		dsn = path + "?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=synchronous(NORMAL)"
	}

	sqlDB, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	// Serialized connection pool keeps Raspberry Pi memory tiny and eliminates SQLITE_BUSY on writes.
	sqlDB.SetMaxOpenConns(1)
	sqlDB.SetMaxIdleConns(1)
	sqlDB.SetConnMaxLifetime(0)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Ensure pragmas are active even for :memory: databases.
	for _, pragma := range []string{
		"PRAGMA foreign_keys = ON;",
		"PRAGMA busy_timeout = 5000;",
	} {
		if _, err := sqlDB.ExecContext(ctx, pragma); err != nil {
			_ = sqlDB.Close()
			return nil, fmt.Errorf("apply %s: %w", pragma, err)
		}
	}

	store := &Store{
		DB:      sqlDB,
		Queries: sqlcdb.New(sqlDB),
		Path:    path,
	}

	if err := store.Migrate(ctx); err != nil {
		_ = sqlDB.Close()
		return nil, fmt.Errorf("run migrations: %w", err)
	}
	if err := store.SeedDefaults(ctx); err != nil {
		_ = sqlDB.Close()
		return nil, fmt.Errorf("seed defaults: %w", err)
	}
	return store, nil
}

func (s *Store) Close() error {
	return s.DB.Close()
}

func (s *Store) Migrate(ctx context.Context) error {
	if _, err := s.DB.ExecContext(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version TEXT PRIMARY KEY,
			applied_at TEXT NOT NULL
		);
	`); err != nil {
		return err
	}

	entries, err := fs.ReadDir(migrations.FS, ".")
	if err != nil {
		return err
	}
	var files []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".sql") {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)

	for _, name := range files {
		var exists int
		err := s.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM schema_migrations WHERE version = ?`, name).Scan(&exists)
		if err != nil {
			return err
		}
		if exists > 0 {
			continue
		}

		body, err := fs.ReadFile(migrations.FS, name)
		if err != nil {
			return err
		}

		tx, err := s.DB.BeginTx(ctx, nil)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, string(body)); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("migration %s failed: %w", name, err)
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)`, name, auth.NowUTC()); err != nil {
			_ = tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) SeedDefaults(ctx context.Context) error {
	now := auth.NowUTC()

	settings := map[string]string{
		"app_title":              "FACET",
		"normality_description":  "Not yet defined by the group. Admins can customize this description in Settings.",
		"overall_formula_status": "undecided",
		"trend_window_days":      "14",
	}
	for k, v := range settings {
		if _, err := s.DB.ExecContext(ctx, `INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)`, k, v, now); err != nil {
			return err
		}
	}

	categories := []struct {
		id    string
		name  string
		color string
	}{
		{"cat_friends", "Friends", "#D1FF65"},
		{"cat_classmates", "Classmates", "#B29AFF"},
		{"cat_coworkers", "Coworkers", "#60A5FA"},
		{"cat_acquaintances", "Acquaintances", "#34D399"},
		{"cat_legends", "Legends", "#FBBF24"},
	}
	for _, c := range categories {
		if _, err := s.DB.ExecContext(ctx, `INSERT OR IGNORE INTO categories (id, name, color, created_at) VALUES (?, ?, ?, ?)`, c.id, c.name, c.color, now); err != nil {
			return err
		}
	}

	achievements := []struct {
		key, scope, title, desc, ruleType, icon string
		threshold, minSample, gated             int
	}{
		{"rated_1", "member", "First Impression", "Rate 1 distinct profile in the collection.", "distinct_rated", "sparkles", 1, 0, 0},
		{"rated_10", "member", "Getting Started", "Rate 10 distinct profiles (edits do not double-count).", "distinct_rated", "flame", 10, 0, 0},
		{"rated_50", "member", "Dedicated Scout", "Rate 50 distinct profiles across the collection.", "distinct_rated", "compass", 50, 0, 0},
		{"rated_100", "member", "Centurion", "Rate 100 distinct profiles across the collection.", "distinct_rated", "crown", 100, 0, 0},
		{"added_20", "member", "Roster Builder", "Add 20 profiles to the shared collection.", "profiles_added", "user-plus", 20, 0, 0},
		{"rated_all", "member", "Complete Roster", "Rate every eligible profile currently in the collection.", "all_eligible_rated", "check-circle", 1, 1, 0},
		{"active_6m", "member", "Six Months Strong", "Stay active in the group for at least 6 months (180 days).", "tenure_days", "calendar", 180, 1, 0},
		{"most_discussed", "profile", "Most Discussed", "Among the highest combined reviews and discussion comments (minimum 3 entries).", "most_discussed", "message-square", 3, 3, 0},
		{"consistent", "profile", "Consistent", "Strong rater agreement with low average score spread across attributes (minimum 3 raters).", "consistent", "target", 12, 3, 0},
		{"spotlight", "profile", "Spotlight", "High recent distinct rater activity in the trending window (minimum 3 raters).", "spotlight", "zap", 3, 3, 0},
		{"well_known", "profile", "Well-Known", "Rated by at least half of active group members (minimum 3 raters).", "well_known", "users", 50, 3, 0},
		{"formula_elite", "profile", "Overall Elite", "Locked until the group approves an overall scoring formula and thresholds.", "formula_overall", "lock", 85, 3, 1},
		{"formula_all_rounder", "profile", "Balanced All-Rounder", "Locked until the group approves an overall scoring formula and thresholds.", "formula_overall", "lock", 75, 3, 1},
	}
	for _, a := range achievements {
		if _, err := s.DB.ExecContext(ctx, `
			INSERT OR IGNORE INTO achievement_definitions
			(key, scope, title, description, rule_type, threshold, min_sample_size, icon, gated_by_formula, enabled, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
			a.key, a.scope, a.title, a.desc, a.ruleType, a.threshold, a.minSample, a.icon, a.gated, now,
		); err != nil {
			return err
		}
	}

	return nil
}

// VacuumBackup creates a SQLite-consistent standalone backup file using VACUUM INTO.
func (s *Store) VacuumBackup(ctx context.Context, destPath string) error {
	if err := os.MkdirAll(filepath.Dir(destPath), 0o750); err != nil {
		return err
	}
	_ = os.Remove(destPath)
	escaped := strings.ReplaceAll(destPath, "'", "''")
	_, err := s.DB.ExecContext(ctx, fmt.Sprintf("VACUUM INTO '%s';", escaped))
	return err
}
