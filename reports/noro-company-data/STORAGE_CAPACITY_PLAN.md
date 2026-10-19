# Storage capacity plan (measured + Fly.io pricing research)

**Production unchanged.** No Fly.io resize/upload performed.

## Measured (local scratch `noro_registry_test`, 2026-10-19)

| Item | Size / count |
|---|---|
| Database size (before today’s samples) | **9,618 MB** |
| Database size (after CO 5k + CT 2k + UK 25k) | **9,649 MB** |
| `NoroRegistryCompany` heap | ~7.4 GB |
| Indexes | ~2.2 GB |
| Rows | **8,159,107** (= 8,127,107 prior + 32,000 new samples) |
| Dump file (prior) | 638 MB compressed |
| CH part1 CSV (local) | 400 MB / 849,999 data rows |
| CH part1 ZIP | 70 MB |
| Full CH one-file ZIP (remote listing) | **471 MB** (not downloaded this session) |

Rough observed density after indexes: **~1.18 KB/row** (9.6 GB / 8.13M).

## Estimated growth (normalized + indexes, not uploaded)

| Corpus | Rows (approx) | Est. DB growth | Notes |
|---|---:|---:|---|
| Current (NY+FL+SEC+samples) | 8.16M | 9.6 GB | measured |
| Full UK Free Product | ~5.0–5.5M | +6–7 GB | 7 monthly parts |
| Full CO | ~3.1M | +3.5–4 GB | public domain |
| Full CT | ~1.3M | +1.5–2 GB | public domain |
| Full PA (deduped entities) | ~2.4M | +2.5–3 GB | public domain |
| Full OR | ~0.57M | +0.7 GB | open data |
| Full DC | ~0.5M | +0.6 GB | CC BY |
| GLEIF LEIs | ~3.5M | +4 GB | CC0 |
| **Subtotal free APPROVED path** | **~24–25M** | **~28–32 GB** | excluding paid SOS |
| Temp import / WAL / raw staging | — | +50–100% during load | need headroom |
| Backups / snapshots | — | ×1–2 of provisioned | |

### Recommended local/private capacity (not provisioned)

| Tier | Capacity | Rationale |
|---|---:|---|
| Minimum viable (current + UK full + CO/CT) | **40 GB** | ~18–20M rows + margin |
| Recommended free-corpus target | **80 GB** | ~25M rows + indexes + WAL + 1 backup |
| With paid CA/TX/etc later | **150–200 GB** | plan only; needs purchase approval |

## Fly.io pricing (from fly.io/docs, researched 2026-10-19)

| Resource | List price | Notes |
|---|---|---|
| Fly Volumes | **$0.15 / GB-month** | Provisioned capacity |
| Volume snapshots | **$0.08 / GB-month** (first 10 GB free) | |
| Managed Postgres storage | **$0.28 / GB-month** | Usage- or provision-based by cluster gen |
| MPG plans | $38 (Basic) … $1,922 (Performance) | CPU/RAM separate from storage |

### Illustrative monthly storage cost (list price; **no discount assumed**)

| Provision | Volumes @ $0.15 | MPG storage @ $0.28 |
|---|---:|---:|
| 40 GB | $6.00 | $11.20 |
| 80 GB | $12.00 | $22.40 |
| 200 GB | $30.00 | $56.00 |

Plus MPG plan compute if using Managed Postgres. **Startup/storage discounts are not assumed approved.**

## Rules for this phase

- Do **not** upload dumps to Fly.io until architecture + storage plan reviewed.
- Do **not** resize/stop/delete production machines or volumes.
- Keep scratch imports on loopback Postgres only (`NORO_REGISTRY_DATABASE_URL` / `REGISTRY_DATABASE_URL`).
- Prefer resumable part downloads (CH parts, Socrata pagination) over single huge restores.
