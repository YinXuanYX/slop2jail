package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/YinXuanYX/slop2jail/internal/api"
	"github.com/YinXuanYX/slop2jail/internal/auth"
	"github.com/YinXuanYX/slop2jail/internal/config"
	"github.com/YinXuanYX/slop2jail/internal/db"
	"github.com/YinXuanYX/slop2jail/internal/db/sqlcdb"
	"github.com/YinXuanYX/slop2jail/internal/seed"
	"github.com/YinXuanYX/slop2jail/internal/sse"
	"github.com/YinXuanYX/slop2jail/internal/uploads"
)

func main() {
	cfg := config.Load()

	sub := "serve"
	args := os.Args[1:]
	if len(args) > 0 && !strings.HasPrefix(args[0], "-") {
		sub = args[0]
		args = args[1:]
	}

	switch sub {
	case "serve":
		runServe(cfg, args)
	case "bootstrap-admin":
		runBootstrapAdmin(cfg, args)
	case "seed-demo":
		runSeedDemo(cfg)
	case "seed-perf":
		runSeedPerf(cfg, args)
	case "backup":
		runBackup(cfg, args)
	default:
		fmt.Fprintf(os.Stderr, "Unknown command %q.\nUsage: facet [serve|bootstrap-admin|seed-demo|seed-perf|backup]\n", sub)
		os.Exit(2)
	}
}

func runServe(cfg config.Config, args []string) {
	fs := flag.NewFlagSet("serve", flag.ExitOnError)
	addr := fs.String("addr", cfg.Addr, "listen address (e.g. 127.0.0.1:8080)")
	_ = fs.Parse(args)
	cfg.Addr = *addr

	store, err := db.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("database init failed: %v", err)
	}
	defer store.Close()

	upStore, err := uploads.NewStore(cfg.UploadsDir)
	if err != nil {
		log.Fatalf("uploads init failed: %v", err)
	}

	hub := sse.NewHub()
	srv := api.NewServer(cfg, store, upStore, hub)

	httpSrv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           srv,
		ReadHeaderTimeout: 10 * time.Second,
	}

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		log.Printf("FACET listening on http://%s (db=%s)", cfg.Addr, cfg.DBPath)
		if err := httpSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("http server failed: %v", err)
		}
	}()

	<-stop
	log.Println("Shutting down FACET gracefully...")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpSrv.Shutdown(ctx)
}

func runBootstrapAdmin(cfg config.Config, args []string) {
	fs := flag.NewFlagSet("bootstrap-admin", flag.ExitOnError)
	username := fs.String("username", "", "admin username (3-32 chars)")
	displayName := fs.String("display-name", "", "admin display name")
	password := fs.String("password", "", "admin password (min 8 chars; prefer --password-stdin in scripts)")
	passwordStdin := fs.Bool("password-stdin", false, "read password from stdin")
	_ = fs.Parse(args)

	u := strings.TrimSpace(*username)
	dn := strings.TrimSpace(*displayName)
	pw := *password
	if *passwordStdin {
		sc := bufio.NewScanner(os.Stdin)
		if sc.Scan() {
			pw = strings.TrimSpace(sc.Text())
		}
	}
	if u == "" || dn == "" || pw == "" {
		log.Fatalf("Usage: facet bootstrap-admin --username <user> --display-name <name> [--password <pw> | --password-stdin]")
	}

	hash, err := auth.HashPassword(pw)
	if err != nil {
		log.Fatalf("invalid password: %v", err)
	}

	store, err := db.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("database init failed: %v", err)
	}
	defer store.Close()

	ctx := context.Background()
	if _, err := store.Queries.GetMemberByUsername(ctx, u); err == nil {
		log.Fatalf("username %q already exists", u)
	}

	now := auth.NowUTC()
	m, err := store.Queries.CreateMember(ctx, sqlcdb.CreateMemberParams{
		ID:           auth.NewID("mem"),
		Username:     u,
		DisplayName:  dn,
		PasswordHash: hash,
		Role:         "admin",
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err != nil {
		log.Fatalf("failed to create admin: %v", err)
	}
	fmt.Printf("Admin created successfully: id=%s username=%s displayName=%q\n", m.ID, m.Username, m.DisplayName)
}

func runSeedDemo(cfg config.Config) {
	store, err := db.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("database init failed: %v", err)
	}
	defer store.Close()

	if err := seed.SeedDemo(context.Background(), store); err != nil {
		log.Fatalf("seed-demo failed: %v", err)
	}
	fmt.Println("Fictional demo dataset seeded. Demo admin login: username=aria password=FacetDemo123!")
}

func runSeedPerf(cfg config.Config, args []string) {
	fs := flag.NewFlagSet("seed-perf", flag.ExitOnError)
	count := fs.Int("count", 5000, "number of synthetic profiles to create")
	_ = fs.Parse(args)

	store, err := db.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("database init failed: %v", err)
	}
	defer store.Close()

	start := time.Now()
	if err := seed.SeedPerf(context.Background(), store, *count); err != nil {
		log.Fatalf("seed-perf failed: %v", err)
	}
	fmt.Printf("Seeded %d synthetic profiles in %s\n", *count, time.Since(start).Round(time.Millisecond))
}

func runBackup(cfg config.Config, args []string) {
	fs := flag.NewFlagSet("backup", flag.ExitOnError)
	out := fs.String("out", "", "destination SQLite backup path")
	_ = fs.Parse(args)
	dest := strings.TrimSpace(*out)
	if dest == "" {
		dest = fmt.Sprintf("%s/facet-%s.db", cfg.BackupDir, time.Now().UTC().Format("20060102-150405"))
	}

	store, err := db.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("database init failed: %v", err)
	}
	defer store.Close()

	if err := store.VacuumBackup(context.Background(), dest); err != nil {
		log.Fatalf("backup failed: %v", err)
	}
	fmt.Printf("SQLite consistent backup written to %s\n", dest)
}
