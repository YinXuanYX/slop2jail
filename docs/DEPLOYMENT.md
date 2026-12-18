# FACET — Raspberry Pi Deployment & Operating Guide

FACET compiles to a **single static Linux binary** (`CGO_ENABLED=0`) with the Vite React UI, self-hosted fonts, PWA assets, and SQLite migrations embedded inside. Production runs with **no Node.js, no external database server, and no public web server**.

---

## 1. Pre-flight Hardware Verification (Run on the Pi)

Confirm CPU architecture, OS bitness, and available memory before choosing the release binary:

```bash
uname -m                  # aarch64 -> facet-linux-arm64; armv7l -> facet-linux-armv7
getconf LONG_BIT          # 64 -> arm64; 32 -> armv7
free -h                   # check actual free/available RAM headroom
df -h /home               # confirm free SD/SSD space for SQLite + encrypted backups
```

> **Note on driver compatibility:** FACET uses `modernc.org/sqlite` (pure Go, no CGO). Verify the downloaded binary launches cleanly on your Pi with `./facet --help` and check migration startup against a temporary DB before switching live traffic.

---

## 2. Directory Layout & Dedicated Unprivileged Account

```text
/home/facet/facet/
  facet                   # single Linux executable
  config.env              # environment config (chmod 600, never commit)
  backup.key              # random passphrase for encrypted backups (chmod 600)
  deploy/
    backup.sh
    restore.sh
  data/facet.db           # persistent SQLite database (WAL mode)
  uploads/profiles/       # private re-encoded avatars outside web root
  backups/                # encrypted daily archives (.tar.gz.enc)
```

Create the unprivileged service user and directories:

```bash
sudo adduser --system --group --home /home/facet --shell /bin/bash facet
sudo -u facet mkdir -p /home/facet/facet/{data,uploads/profiles,backups,deploy}
```

Copy the release binary (`facet-linux-arm64` or `facet-linux-armv7` -> `/home/facet/facet/facet`), `deploy/backup.sh`, `deploy/restore.sh`, and `config.env.example` -> `/home/facet/facet/config.env`:

```bash
chmod 750 /home/facet/facet/facet /home/facet/facet/deploy/backup.sh /home/facet/facet/deploy/restore.sh
chmod 600 /home/facet/facet/config.env
```

Generate a strong backup encryption passphrase (store a copy safely off the Pi!):

```bash
sudo -u facet bash -c 'umask 077 && openssl rand -base64 48 > /home/facet/facet/backup.key'
```

Edit `/home/facet/facet/config.env` for production:

```env
FACET_ADDR=127.0.0.1:8080
FACET_DB_PATH=/home/facet/facet/data/facet.db
FACET_UPLOADS_DIR=/home/facet/facet/uploads/profiles
FACET_BACKUP_DIR=/home/facet/facet/backups
FACET_BASE_URL=https://<your-pi-hostname>.<your-tailnet>.ts.net
FACET_COOKIE_SECURE=true
FACET_SESSION_TTL_HOURS=720
FACET_INVITE_TTL_HOURS=72
FACET_BACKUP_KEY_FILE=/home/facet/facet/backup.key
# Optional off-Pi sync target (rsync path or rclone:remote/path):
# FACET_BACKUP_REMOTE=
```

---

## 3. Bootstrap the First Admin

Never start with default passwords. Run the local bootstrap command as `facet`:

```bash
sudo -u facet bash -c 'cd /home/facet/facet && printf "YOUR_STRONG_PASSWORD\n" | ./facet bootstrap-admin --username admin --display-name "Group Admin" --password-stdin'
```

---

## 4. Install systemd Service & Daily Backup Timer

```bash
sudo cp deploy/facet.service /etc/systemd/system/facet.service
sudo cp deploy/facet-backup.service /etc/systemd/system/facet-backup.service
sudo cp deploy/facet-backup.timer /etc/systemd/system/facet-backup.timer

sudo systemctl daemon-reload
sudo systemctl enable --now facet.service
sudo systemctl enable --now facet-backup.timer

sudo systemctl status facet.service
sudo systemctl list-timers facet-backup.timer
```

Verify loopback binding only:

```bash
ss -tlnp | grep 8080     # must show 127.0.0.1:8080 (NOT 0.0.0.0)
curl -fsS http://127.0.0.1:8080/api/health
```

---

## 5. Private HTTPS via Tailscale Serve (No Public Ports, No Funnel)

Expose FACET privately over Tailscale HTTPS without opening router ports or enabling Tailscale Funnel:

```bash
sudo tailscale serve --bg http://127.0.0.1:8080
tailscale serve status
```

- **Never run `tailscale funnel`.**
- Verify your Tailscale plan / device-sharing policy covers the actual friend group size (<10 friends).
- In Tailscale ACLs, restrict friend access to port `443` on the Pi node only (do not expose SSH or other Pi services).
- Keep Tailscale network membership and FACET single-use app invitations as two independent layers of access control.

---

## 6. Backup, Restore & Retention Policy

### What deletion removes vs. backup retention
- Deleting a rating immediately removes it from live stats, leaderboards, and profile views (and deletes its attached review).
- Deleting a profile archives it immediately and removes its uploaded photo from `uploads/profiles/`.
- Encrypted daily backups keep point-in-time snapshots for `FACET_BACKUP_RETENTION_DAYS` (default **14 days**) so accidental deletions can be recovered; after 14 days, old archives are automatically pruned.

### Run a manual backup & test restore into an empty directory

```bash
sudo -u facet bash -c 'cd /home/facet/facet && set -a && source config.env && set +a && ./deploy/backup.sh'

# Test restoring to an empty scratch directory:
TEST_RESTORE="$(mktemp -d)"
LATEST="$(ls -1t /home/facet/facet/backups/facet-backup-*.tar.gz.enc | head -n 1)"
sudo -u facet /home/facet/facet/deploy/restore.sh "$LATEST" /home/facet/facet/backup.key "$TEST_RESTORE"
ls -la "$TEST_RESTORE/data" "$TEST_RESTORE/uploads/profiles"
rm -rf "$TEST_RESTORE"
```

---

## 7. Safe Upgrade & Rollback Procedure

Because `data/` and `uploads/` live outside the binary, upgrades never overwrite user data:

```bash
# 1. Take a fresh encrypted backup first
sudo -u facet bash -c 'cd /home/facet/facet && set -a && source config.env && set +a && ./deploy/backup.sh'

# 2. Keep the previous binary for instant rollback
sudo -u facet cp /home/facet/facet/facet /home/facet/facet/facet.prev

# 3. Stop service, replace binary, restart (migrations run automatically on startup)
sudo systemctl stop facet.service
sudo install -o facet -g facet -m 750 ./facet-linux-arm64 /home/facet/facet/facet
sudo systemctl start facet.service
sudo systemctl status facet.service
curl -fsS http://127.0.0.1:8080/api/health
```

### Rollback
If an upgrade misbehaves:
```bash
sudo systemctl stop facet.service
sudo -u facet mv /home/facet/facet/facet.prev /home/facet/facet/facet
# If schema changed and you need to restore pre-upgrade DB:
# sudo -u facet /home/facet/facet/deploy/restore.sh <pre-upgrade-backup.tar.gz.enc> /home/facet/facet/backup.key /home/facet/facet
sudo systemctl start facet.service
```

---

## 8. Pi Verification Checklist (Run Directly on Target Hardware)

Because development tests run on an x86_64 cloud environment, run these checks on the live Raspberry Pi after installation:

- [ ] Confirm architecture (`uname -m`) & 32/64-bit userland (`getconf LONG_BIT`) match chosen binary.
- [ ] Confirm `sqlite3` / `modernc.org/sqlite` opens and runs migrations cleanly on the Pi CPU.
- [ ] Measure live RAM headroom under load (`ps -o rss,vsz,pcpu,comm -p $(pgrep facet)` and `free -h`).
- [ ] Verify `systemctl restart facet.service` preserves data across restart.
- [ ] Verify `tailscale serve status` serves HTTPS only on the tailnet (Funnel OFF, no public ports open).
- [ ] Verify daily backup timer (`systemctl start facet-backup.service`) and off-Pi sync target if configured.
