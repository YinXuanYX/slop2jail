#!/usr/bin/env python3
"""
FACET 5,000-profile + 9 concurrent active sessions scale benchmark.
Measures server RSS memory, CPU usage, and p50/p95 latencies against a live binary.
"""
import concurrent.futures
import http.cookiejar
import json
import os
import statistics
import subprocess
import tempfile
import time
import urllib.request


def make_client(base_url: str, username: str, password: str):
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    body = json.dumps({"username": username, "password": password}).encode()
    req = urllib.request.Request(
        f"{base_url}/api/auth/login",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with opener.open(req, timeout=10) as resp:
        data = json.loads(resp.read().decode())
    return opener, data["csrfToken"]


def timed_get(opener, url: str) -> float:
    t0 = time.perf_counter()
    with opener.open(url, timeout=15) as resp:
        resp.read()
        assert resp.status == 200
    return (time.perf_counter() - t0) * 1000.0


def timed_put(opener, csrf: str, url: str, payload: dict) -> float:
    t0 = time.perf_counter()
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "X-CSRF-Token": csrf},
        method="PUT",
    )
    with opener.open(req, timeout=15) as resp:
        resp.read()
        assert resp.status == 200
    return (time.perf_counter() - t0) * 1000.0


def read_proc_rss_mb(pid: int) -> float:
    try:
        with open(f"/proc/{pid}/status") as f:
            for line in f:
                if line.startswith("VmRSS:"):
                    return int(line.split()[1]) / 1024.0
    except OSError:
        pass
    return 0.0


def read_proc_cpu_sec(pid: int) -> float:
    try:
        with open(f"/proc/{pid}/stat") as f:
            parts = f.read().split()
            utime, stime = int(parts[13]), int(parts[14])
            ticks = os.sysconf(os.sysconf_names["SC_CLK_TCK"])
            return (utime + stime) / float(ticks)
    except OSError:
        return 0.0


def main():
    binary = os.environ.get("FACET_BIN", "/tmp/facet")
    tmp = tempfile.mkdtemp(prefix="facet-perf-")
    db_path = os.path.join(tmp, "facet.db")
    up_dir = os.path.join(tmp, "uploads")
    port = 18089
    base = f"http://127.0.0.1:{port}"
    env = {**os.environ, "FACET_DB_PATH": db_path, "FACET_UPLOADS_DIR": up_dir, "FACET_ADDR": f"127.0.0.1:{port}"}

    print("1. Seeding 5,000 synthetic profiles & 9 member accounts...")
    t0 = time.perf_counter()
    subprocess.run([binary, "seed-perf", "--count", "5000"], env=env, check=True)
    seed_sec = time.perf_counter() - t0
    db_mb = os.path.getsize(db_path) / (1024 * 1024)
    print(f"   Seed completed in {seed_sec:.2f}s (DB size: {db_mb:.2f} MB)")

    proc = subprocess.Popen([binary, "serve", "--addr", f"127.0.0.1:{port}"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        # Wait for health
        for _ in range(40):
            try:
                urllib.request.urlopen(f"{base}/api/health", timeout=1).read()
                break
            except Exception:
                time.sleep(0.1)

        rss_idle = read_proc_rss_mb(proc.pid)
        cpu_before = read_proc_cpu_sec(proc.pid)

        print("2. Logging in 9 concurrent member sessions...")
        accounts = [("perfadmin", "PerfAdmin123!")] + [(f"perfuser{i}", "PerfMember123!") for i in range(2, 10)]
        clients = [make_client(base, u, p) for u, p in accounts]

        latencies = {
            "people_page": [],
            "people_search_sort": [],
            "leaderboard_looks": [],
            "home": [],
            "profile_detail": [],
            "random_draw": [],
            "rating_write": [],
        }

        def worker(idx: int):
            opener, csrf = clients[idx]
            local = {k: [] for k in latencies}
            for step in range(8):
                page = (step % 5) + 1
                local["people_page"].append(timed_get(opener, f"{base}/api/profiles?page={page}&pageSize=24&sort=looks&dir=desc"))
                local["people_search_sort"].append(timed_get(opener, f"{base}/api/profiles?page=1&pageSize=24&q=Avery&scoreAttr=looks&minScore=50&sort=looks"))
                local["leaderboard_looks"].append(timed_get(opener, f"{base}/api/leaderboard?attribute=looks&scope=group&minCount=2&page=1&pageSize=25"))
                local["home"].append(timed_get(opener, f"{base}/api/home"))
                pid = f"prf_synth_{(idx * 10 + step):05d}"
                local["profile_detail"].append(timed_get(opener, f"{base}/api/profiles/{pid}"))
                local["random_draw"].append(timed_get(opener, f"{base}/api/random?filter=unrated"))
                if step < 3:
                    local["rating_write"].append(
                        timed_put(
                            opener,
                            csrf,
                            f"{base}/api/profiles/prf_synth_{(4500 + idx * 10 + step):05d}/rating",
                            {"looks": 70 + idx, "competence": 65, "real": 80, "humble": 75, "normality": 50},
                        )
                    )
            return local

        print("3. Executing 9-session concurrent workload against 5,000 profiles...")
        t_work = time.perf_counter()
        with concurrent.futures.ThreadPoolExecutor(max_workers=9) as ex:
            results = list(ex.map(worker, range(9)))
        wall_sec = time.perf_counter() - t_work

        for r in results:
            for k, vals in r.items():
                latencies[k].extend(vals)

        rss_peak = read_proc_rss_mb(proc.pid)
        cpu_after = read_proc_cpu_sec(proc.pid)
        cpu_used = cpu_after - cpu_before

        print("\n=== BENCHMARK RESULTS (5,000 profiles, 9 concurrent sessions) ===")
        print(f"Wall time:     {wall_sec:.2f}s")
        print(f"Server CPU:    {cpu_used:.2f}s ({(cpu_used / max(wall_sec, 0.01)) * 100:.1f}% of 1 core)")
        print(f"Server RSS:    idle={rss_idle:.1f} MB -> loaded={rss_peak:.1f} MB")
        print(f"SQLite DB:     {db_mb:.2f} MB")
        print("\nEndpoint Latencies (ms):")
        for k, vals in latencies.items():
            s = sorted(vals)
            p50 = statistics.median(s)
            p95 = s[min(len(s) - 1, int(len(s) * 0.95))]
            mx = s[-1]
            print(f"  {k:<20} n={len(s):<3} p50={p50:6.1f}ms  p95={p95:6.1f}ms  max={mx:6.1f}ms")
    finally:
        proc.terminate()
        proc.wait(timeout=5)


if __name__ == "__main__":
    main()
