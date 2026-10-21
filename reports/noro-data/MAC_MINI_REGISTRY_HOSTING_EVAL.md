# Mac mini + external SSD as NORO registry host — evaluation

**Date:** 2026-10-21  
**Scope:** Read-only analysis against measured local registry + Fly `n0ro`. **No purchases, no production changes.**  
**Related:** PR #73 · `PRODUCTION_PAID_PATH.md` · `tools/noro-registry/migrate/`

---

## Verdict

| Decision | Recommendation |
|---|---|
| **Primary production registry for paying API customers (first revenue)** | **NO-GO** |
| **Self-hosted Mac mini as optional Phase-2 / cost-down host** | **CONDITIONAL GO** — only after (or instead of) a cloud MVP **if** you accept residential power/ISP risk and implement the tunnel + UPS + monitoring plan below |
| **Cheapest path to searchable paid API this month** | Still **Fly Option A** (~USD 40–45/mo all-in) from `PRODUCTION_PAID_PATH.md` |

**Why NO-GO as sole primary:** Fly app in `lhr` calling a home Mac in Morocco adds cross-continent latency, residential ISP/NAT/power failure modes, and DIY on-call. That is a poor fit for the *first* paying customers when a ~USD 25–30/mo Fly incremental path already exists. Capex ≈ **10.3k MAD** only breaks even vs Fly incremental after **~3 years** (see §4).

---

## 1. Real current setup (measured — no rebuild)

| Fact | Value |
|---|---|
| Database | `noro_registry_test` @ `127.0.0.1` |
| PostgreSQL | **16.15** (Ubuntu package on current agent VM) |
| Extensions | **`pg_trgm` 1.6**, `plpgsql` |
| Rows | **4,310,431** (NY 4,302,406 + SEC 8,025) — **not** 8.1M; **FL = 0** |
| DB size | **4,894 MB** (table+indexes ≈ 4,886 MB; heap 3,707 MB; indexes 1,178 MB) |
| Dump | `/tmp/registry-rebuild/dumps/noro_registry_test_ny_sec_20261021.dump` · **276 MB** · sha256 `beb443c9…6274` |
| Local query sample | name LIKE ~**6 ms**; companyNumber ~**3 ms** (loopback) |
| Default PG knobs (this VM) | `shared_buffers` 128 MB · `max_connections` 100 — under-tuned; Mac should target ~2 GB shared_buffers for this corpus |
| Growth | +FL historical ≈ **+3.8M rows / ~+5 GB**; long-term multi-state plan previously ~28–32 GB |
| Fly app that remains | `n0ro` **shared-cpu-2x / 2048 MB** · volume **10 GB** · product `DATABASE_URL` / Stripe / OAuth stay on Fly |
| Registry on Fly today | **Unset** — no `NORO_REGISTRY_DATABASE_URL` |

**Compatibility:** Target Postgres **16.x** (or 15+) with `CREATE EXTENSION pg_trgm`. Schema = existing `NoroRegistryCompany` migrations. App already supports private hosts only when `NORO_REGISTRY_ALLOW_PRIVATE_NETWORK=1` (`.internal` / `.flycast` / `fdaa:`). A home host via Tailscale would need a **small follow-up allowlist** for `*.ts.net` / CGNAT Tailscale IPs (not implemented as production yet — requires your approval before deploy).

**Memory for measured corpus:** Working set ~5 GB. **16 GB unified Mac mini RAM is enough** (≈2 GB Postgres shared_buffers + OS + headroom). **24 GB** only if you plan concurrent heavy imports + FL soon on the same box.

---

## 2. Minimum hardware worth buying (Morocco prices)

### Recommendation (cheapest adequate)

| Component | Spec | Role |
|---|---|---|
| **Mac mini** | **M4 · 16 GB · 256 GB internal** | OS + Postgres binaries; **not** primary data volume |
| **Data SSD** | **1 TB external USB-C 3.2 Gen2** (≥500 MB/s sustained read; prefer enclosed SSD not spinning HDD) | `PGDATA` |
| **Backup** | **Second 1 TB SSD** (or dedicated HDD if budget-tight) kept offline/rotated | Independent copy of dumps |
| **UPS** | **600–1000 VA line-interactive, French (Type E/F) outlets** | Clean shutdown; note some cheap UPS list NEMA (US) plugs — **avoid** for Morocco |
| **Network** | Built-in **Gigabit Ethernet** to router (prefer Ethernet over Wi‑Fi) | Stability |
| **RAM upgrade to 24 GB** | **Not required** for 4.31M; skip for MVP | Save ~4.5k MAD vs 24/512 listings |

**Do not put Postgres solely on the 256 GB internal drive** long-term: OS updates + WAL + dumps will pressure it. External 1 TB is enough for current 5 GB + FL + years of growth (2 TB only if you want comfort, not because 1 TB is full).

### Verified Moroccan list prices (check live before buy)

| Item | Price (MAD) | Source | Status |
|---|---:|---|---|
| Mac mini M4 16 GB / 256 GB | **7,290** | [Fournipro](https://www.fournipro.ma/informatique-accessoires/boutique-apple/computing/mac-mini.html) | **Verified listing** |
| Same config (compare) | 8,190 | [Toko.ma UltraPc](https://www.toko.ma/desktop/apple/apple-mac-mini-m4-10-core-cpu-10-core-gpu-16gb-ram-256gb-ssd-4013/) | Verified aggregator |
| Mac mini M4 16 GB / 512 GB | 9,499 | Fournipro | Verified listing (précommande noted) |
| Mac mini M4 24 GB / 512 GB | 11,790 | Fournipro | Verified listing (précommande) |
| SanDisk Portable SSD 1 TB | **1,212.50** | [Amkoy](https://www.amkoy.ma/product/sasandisk-portable-ssd-sdssde30-1tb-external-36924) | Verified listing |
| ADATA SD810 1 TB | 999 | [Techspace](https://techspace.ma/collections/stockage-externe) | Verified listing |
| SanDisk Portable SSD 2 TB | 2,899 | [Nextlevelpc](https://nextlevelpc.ma/743-ssd-externe) | Verified listing |
| Hikvision UPS 600 VA | 450–561 | [systeme-alarme.ma](https://www.systeme-alarme.ma/32-onduleurs-maroc) / Jumia | Verified range — **confirm FR outlets** |
| Hikvision UPS 1000 VA | 696–922 | same | Verified range |

**Estimates (not single-SKU verified):** Ethernet cable/switch if needed **100–300 MAD**; delivery **30–50 MAD**.

### SSD interface / endurance notes

- Prefer **USB-C 3.2 Gen2** (10 Gbps) Thunderbolt-compatible cable; avoid USB hubs for `PGDATA`.
- Sustained write during restore/import matters more than peak marketing MB/s; any modern portable SSD ≥500 MB/s is fine for this read-heavy registry.
- Thermals: do not enclose the drive in a sealed box; elevated overnight write (restore) can throttle cheap enclosures — restore once, then mostly reads.
- Endurance: registry is read-dominated; consumer SSD TBW is adequate if WAL/checkpoints are normal.

---

## 3. Network architecture

```
[Customers]
    │ HTTPS
    ▼
[Fly.io n0ro  ·  lhr  ·  Next.js API]
    │ private overlay only (no public :5432)
    │ Tailscale / WireGuard / Cloudflare Tunnel* 
    ▼
[Mac mini · Postgres 16  listen on overlay IP only]
    │
    ▼
[External SSD · PGDATA]
    +
[2nd disk · encrypted dumps]     [UPS]
```

\*Prefer **Tailscale** (or WireGuard) mesh: Mac joins; Fly Machine runs Tailscale sidecar or subnet router. Postgres binds `100.x` / Tailscale IP only. Firewall: deny WAN:5432 entirely.

**Cloudflare Tunnel** can expose an origin without inbound ports, but terminating Postgres through HTTP tunnels is awkward; use Tunnel for SSH/admin, Tailscale for DB.

### Can Fly reach the Mac reliably?

| Topic | Assessment |
|---|---|
| Inbound residential port-forward | **Do not use** — dynamic IP, CGNAT, attack surface |
| Outbound overlay (Tailscale) | **Works** without static IP; Mac dials out |
| Latency Fly `lhr` → Morocco | **Dominant cost** — typically tens to low hundreds of ms RTT; local 3–6 ms becomes ~50–150+ ms API path |
| Public Postgres | **Forbidden** in this plan |
| Auth | SCRAM password + TLS (`sslmode=require`) + overlay ACL + connection limit (`max_connections` + PgBouncer optional) |
| Key rotation | Rotate DB password + Tailscale auth keys quarterly; store only in Fly secrets |
| Pooling | App already uses Prisma pool; add PgBouncer on Mac if connection storms appear |

### Failure modes

| Failure | Customer impact | Mitigation |
|---|---|---|
| Home power cut | Registry 503 | UPS + `launchd` autostart Postgres/Tailscale; graceful shutdown script |
| ISP outage | Registry 503 | Second LTE failover **optional/expensive**; else accept downtime |
| Mac/SSD failure | Registry 503 + restore time | Second backup disk + tested `pg_restore` |
| Overlay down | Registry 503 | Healthcheck on Fly; fail closed (no public fallback) |
| App still up | Product/auth/billing continue | Correct — only registry search/Verify enrichment fail |

**Auto-recovery after restart:** `launchd` KeepAlive for `postgres` + Tailscale; external volume mount via `fstab`/automount with encrypted volume password in Keychain (ops procedure). UPS signals shutdown via `NUT`/vendor tool if supported.

**Reliability for paying customers:** **Insufficient as sole dependency** without published soft SLA (“best effort registry”) and monitoring. Acceptable for internal/beta if Fly Option A is not chosen.

---

## 4. Complete operating cost

FX for planning tables: **≈ 10 MAD / 1 USD** (approximate; label as planning rate).

### One-time purchase (recommended MVP kit)

| Line | MAD | Notes |
|---|---:|---|
| Mac mini M4 16/256 | 7,290 | Fournipro verified |
| External SSD 1 TB (data) | 1,213 | Amkoy SanDisk verified (or 999 ADATA) |
| Second 1 TB (backup) | 999–1,213 | Independent target |
| UPS 600–1000 VA | 450–922 | Prefer FR outlets |
| Cables / smalls | ~200 | Estimate |
| **Total initial** | **≈ 10,150 – 10,850 MAD** | **~USD 1,015 – 1,085** |

24 GB / 512 GB Mac instead: **+≈ 4,500 MAD** — not justified by measured 4.9 GB DB.

### Monthly operating cost (Mac path)

| Line | MAD/mo | Assumption |
|---|---:|---|
| Electricity | **≈ 15 – 20** | **20 W average** × 24×30 = **14.4 kWh/mo** × ONEE ~1.07–1.38 MAD/kWh ([ONEE grid](https://www.one.org.ma/FR/pages/interne.asp?esp=1&id1=3&id2=113&t2=1)) as **marginal** household kWh |
| Tailscale | **0** | Free personal / sufficient nodes for 1 Mac + 1 Fly |
| Cloudflare (optional admin) | **0** | Free tunnel tier for SSH only |
| Internet upgrade | **0** unless current line is unstable | Only if measured packet loss is high |
| **Fly app remaining** | **≈ 150 – 200 MAD** (~USD 15–20) | Keep `shared-cpu-2x:2GB` + 10 GB volume; **no registry volume growth required** |
| **Mac path total monthly** | **≈ 165 – 220 MAD** (~USD 17–22) | After hardware is owned |

### Compare to cloud options (from prior report)

| Option | Monthly (USD) | Monthly (≈ MAD) | Capex |
|---|---:|---:|---|
| Fly sidecar MVP (A) | 40–45 | 400–450 | ~0 |
| Fly + Managed PG (B) | 60–70 | 600–700 | ~0 |
| **Mac mini + Fly app** | **17–22** | **165–220** | **~10.5k MAD** |

**Break-even vs Fly A incremental (~USD 27.5/mo):** ~**37 months** of hardware amortization. Mac wins on cash only if you stay ≥3 years and eat reliability risk.

---

## 5. Safe migration plan (do not execute without approval)

1. **Buy/setup Mac** — macOS updates; FileVault; create `noro_registry` user; Ethernet.
2. **Attach external SSD** — APFS encrypted volume `NORORegistry`; never the only copy of dumps.
3. **Install Postgres 16** (Postgres.app or Homebrew) · `CREATE EXTENSION pg_trgm`.
4. **Copy dump** from verified artifact (`*.dump` + sha256) — keep original on agent/backup disk.
5. **`pg_restore`** into empty DB · run `npm run registry:reconcile` + `registry:smoke` · expect **4,310,431**, FL=0, dups=0.
6. **Tune** `shared_buffers≈2GB`, `effective_cache_size≈8GB`, `max_connections` modest; optional PgBouncer.
7. **Overlay** — Tailscale on Mac + Fly; Postgres `listen_addresses` = Tailscale IP only; `pg_hba` require scram+ssl from Fly node IPs.
8. **Latency/concurrency test** from a Fly console / staging Machine: p50/p95 search; concurrent 20–50.
9. **Code gate** — if using Tailscale hostname, approve small allowlist patch; set Fly secrets:
   - `NORO_REGISTRY_DATABASE_URL=…`
   - `NORO_REGISTRY_ALLOW_PRIVATE_NETWORK=1` (only if host matches approved private patterns)
   - keep purchase/live Stripe flags **off**
10. **Flip traffic** — deploy; monitor 503 rate; registry healthcheck every 30s.
11. **Backups** — nightly `pg_dump -Fc` to second disk + offsite copy; test restore monthly.
12. **Rollback** — `fly secrets unset NORO_REGISTRY_DATABASE_URL` → API returns registry_unavailable; product DB untouched. Do **not** decommission Fly app DB.

**Acceptance gates before any customer-facing claim:** reconcile counts match; smoke provenance OK; 15-minute chaos (unplug WAN briefly) shows clean 503 + recovery; payments still disabled.

---

## 6. Commercial and security

- Auth, API keys, usage metering: **unchanged** on Fly.
- Default commercial licences remain **NY + SEC only**; FL not exposed.
- Stripe live checkout / dataset purchase: **stay disabled** until your explicit approval.
- Local accessibility ≠ redistribution rights — already enforced via licence allowlist in PR #73 code.

---

## 7. Deliverables summary

| Item | Result |
|---|---|
| **GO / NO-GO** | **NO-GO** as sole primary for first paying customers; **CONDITIONAL GO** as Phase-2 self-host |
| **Min hardware** | M4 **16 GB / 256 GB** + **1 TB** USB-C SSD + **2nd 1 TB** backup + **UPS 600–1000 VA (FR outlets)** |
| **Initial budget** | **≈ 10,150 – 10,850 MAD** |
| **Monthly opex** | **≈ 165 – 220 MAD** (Fly app + electricity + free overlay) |
| **vs cloud** | Cheaper monthly after ownership; **worse reliability/latency**; break-even ~**3 years** vs Fly A |
| **Approvals before any prod change** | (1) Architecture choice: Fly A vs Mac CONDITIONAL (2) Capex spend if Mac (3) Allowlist patch for Tailscale hosts if needed (4) Secret set + deploy (5) Still no live payments |

### Exact approvals required

1. **Choose path:** `APPROVE OPTION A MVP` (Fly) **or** `APPROVE MAC MINI PHASE-2` (self-host with accepted SLA).  
2. If Mac: approve **hardware purchase budget ~11k MAD** and **Tailscale-based private connectivity**.  
3. Approve **production secret + deploy** only after acceptance tests pass.  
4. Live Stripe / purchases: **separate** explicit approval (unchanged).

---

*No hardware purchased. No Fly changes. No secrets changed. Dataset not rebuilt.*
