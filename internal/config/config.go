package config

import (
	"bufio"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Addr          string
	DBPath        string
	UploadsDir    string
	BackupDir     string
	BaseURL       string
	CookieSecure  bool
	SessionTTL    time.Duration
	InviteTTL     time.Duration
	MaxUploadSize int64
}

// Load reads optional env file (FACET_CONFIG or config.env) without overwriting
// explicitly set environment variables, then builds Config with safe defaults.
func Load() Config {
	envFile := os.Getenv("FACET_CONFIG")
	if envFile == "" {
		if _, err := os.Stat("config.env"); err == nil {
			envFile = "config.env"
		}
	}
	if envFile != "" {
		loadDotEnv(envFile)
	}

	sessionHours := envInt("FACET_SESSION_TTL_HOURS", 720)
	inviteHours := envInt("FACET_INVITE_TTL_HOURS", 72)

	return Config{
		Addr:          envStr("FACET_ADDR", "127.0.0.1:8080"),
		DBPath:        envStr("FACET_DB_PATH", filepath.Join("data", "facet.db")),
		UploadsDir:    envStr("FACET_UPLOADS_DIR", filepath.Join("uploads", "profiles")),
		BackupDir:     envStr("FACET_BACKUP_DIR", "backups"),
		BaseURL:       strings.TrimRight(envStr("FACET_BASE_URL", "http://127.0.0.1:8080"), "/"),
		CookieSecure:  envBool("FACET_COOKIE_SECURE", false),
		SessionTTL:    time.Duration(sessionHours) * time.Hour,
		InviteTTL:     time.Duration(inviteHours) * time.Hour,
		MaxUploadSize: 5 * 1024 * 1024, // 5 MB
	}
}

func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()

	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		k = strings.TrimSpace(k)
		v = strings.Trim(strings.TrimSpace(v), `"'`)
		if k != "" && os.Getenv(k) == "" {
			_ = os.Setenv(k, v)
		}
	}
}

func envStr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func envInt(key string, fallback int) int {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return n
		}
	}
	return fallback
}

func envBool(key string, fallback bool) bool {
	if v := strings.TrimSpace(strings.ToLower(os.Getenv(key))); v != "" {
		return v == "1" || v == "true" || v == "yes"
	}
	return fallback
}
