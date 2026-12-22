# FACET

Private, invite-only five-attribute character collection and rating web app designed for a small friend group (<10 friends), built to run as a single lightweight Go + SQLite binary on a Raspberry Pi behind Tailscale Serve.

## Core Design & Rules

- **Five Attributes (`0–100` integer, unset by default):** `Looks`, `Competence`, `Real`, `Humble`, and `Normality` (label fixed, helper description admin-configurable). Zero (`0`) is a deliberate score; untouched attributes start unset (`null`).
- **Overall Formula Intentionally Undecided:** Each attribute shows its own arithmetic mean and sample size (`n`). Overall rankings, automatic group tiers, and formula-dependent badges remain explicitly gated until the group decides the formula.
- **One Shared Tier List:** Every member arranges the same S–F board. Each move is saved on its own, so two people editing at once keep both moves, and open boards update live.
- **Group Chat:** One live room for all members, under real names, with photos, videos and files of any size, limited only by free disk space. Browsers shrink photos and drop their EXIF/GPS data before upload. Videos are stored as sent and play inline. Members tag each other with `@`, reply, react, and edit or delete their own messages. Admins delete any.
- **Privacy & Integrity:** Invite-only access, Argon2id passwords, HttpOnly/SameSite/Secure sessions, CSRF protection, rate limiting, explicit member-profile linking to block self-ratings, Blind Mode, per-submission Anonymous mode (zero author leakage in APIs/feeds/SSE), private EXIF-stripped avatar storage, and atomic rating + revision transactions.

## Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion (`motion/react`), Custom SVG Live 5-Axis Radar, Recharts, Lucide React, self-hosted Archivo (studio pages) and Space Grotesk / Inter / JetBrains Mono (3D desk) fonts, PWA static-asset Service Worker.
- **Backend:** Go 1.24, Chi router, same-origin JSON REST API, authenticated SSE live updates, Go `embed` serving Vite production build.
- **Database:** Local SQLite (`modernc.org/sqlite`, `CGO_ENABLED=0`, WAL mode, foreign keys enforced), versioned embedded migrations, `sqlc` typed queries.

## Quick Start (Local Development)

1. Copy sample configuration (optional — safe defaults work out of the box):
   ```bash
   cp config.env.example config.env
   ```
2. Build the frontend & Go binary:
   ```bash
   cd web && npm ci && npm run build && cd ..
   go build -o bin/facet ./cmd/facet
   ```
3. Bootstrap your first admin account:
   ```bash
   printf "MyStrongPass123!\n" | ./bin/facet bootstrap-admin --username admin --display-name "Admin" --password-stdin
   ```
4. *(Optional, development only)* Seed fictional demo profiles & members (`aria` / `FacetDemo123!`):
   ```bash
   ./bin/facet seed-demo
   ```
5. Start the server:
   ```bash
   ./bin/facet serve
   # Open http://127.0.0.1:8080
   ```

## Testing & Releases

```bash
# Frontend typecheck + lint + build
cd web && npm run typecheck && npm run lint && npm run build && cd ..

# Regenerate sqlc queries (if SQL changed)
sqlc generate

# Go vet + unit & API integration tests
go vet ./...
go test -v -count=1 ./...

# Cross-compile Raspberry Pi binaries (arm64, armv7, amd64)
make release-pi
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Raspberry Pi systemd, Tailscale Serve, encrypted backup/restore, upgrade, and rollback instructions.
