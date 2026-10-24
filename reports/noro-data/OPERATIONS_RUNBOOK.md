# Marketplace operations runbook

**RC:** `marketplace-rc1` @ `bcb5db4`  
**Support owner:** see `LAUNCH_APPROVALS.md` row **SUP** (PENDING until named)

## Pause uploads and purchases (under 5 minutes)

Fly secrets / env (production app `n0ro` unless staging app approved):

```bash
# Purchases off
fly secrets set -a n0ro NORO_MARKETPLACE_PURCHASES_ENABLED=0

# Seller uploads closed (allowlist alone still admits named accounts — clear if needed)
fly secrets unset -a n0ro NORO_MARKETPLACE_SELLER_UPLOADS_OPEN
fly secrets set -a n0ro NORO_MARKETPLACE_SELLER_ALLOWLIST=

# Confirm
curl -sS https://<host>/api/noro-data/marketplace/health | jq '{purchasesEnabled,sellerUploadsOpen,blockers}'
```

Staging: same commands with `-a <staging-app>` after A3.

## Take down a dataset

Admin UI: `/data/marketplace` → Admin → select dataset → `takedown` / `suspend` with reason ≥ 8 chars.

API:

```bash
POST /api/noro-data/marketplace/datasets/{id}/admin
{ "action": "takedown", "reason": "Policy violation: …" }
```

Effects: listing suspended/unpublished; entitlements revoked; downloads return unavailable; audit `entitlements_revoked`.

## Revoke download access

| Scope | Action |
|---|---|
| One dataset (all buyers) | Admin takedown / seller withdraw |
| One buyer (single order) | Mark purchase `REVOKED` / `REFUNDED` via admin fulfill/refund path; download grant redeem re-checks entitlement |
| Short-lived grants | Grants expire by TTL (default 300s); revocation of entitlement fails redeem even if token unexpired |

There is no public “delete all grants” API — entitlement check is authoritative.

## Roll back a deploy

1. Pause purchases + uploads (above).
2. Redeploy previous image: `fly releases -a n0ro` then `fly deploy -a n0ro --image <previous>`.
3. Re-check health + catalog.
4. Do not drop data or wipe `/data/marketplace`.

## Rights review checklist (before publish)

- [ ] Seller attestation complete (ownership, licence, collection date, permitted uses, PII flag)
- [ ] Evidence file present when rights scanner requests it
- [ ] Quality PASS or audited `accept_quality_warn`
- [ ] Legal approve by an admin **who is not the dataset owner**
- [ ] Uncertain rights → leave pending; AI scan is never ownership proof
- [ ] Price and licence match product listing

## Alert thresholds (configure in monitoring)

| Signal | Threshold | Action |
|---|---|---|
| Webhook signature failures | ≥ 5 in 15 min | Investigate secret mismatch / replay attack; pause purchases if sustained |
| Processing failure rate | ≥ 20% of imports in 1h | Pause new uploads; check parser / quota |
| Storage vs seller quota | Any seller ≥ 80% of quota | Notify seller; raise quota only with approval |
| Marketplace 404/500 spikes | ≥ 3× baseline 5xx or sudden 404 on known routes | Check deploy; consider rollback |
| Access-denied spikes | ≥ 50 forbidden on seller routes in 15 min | Possible probing — review allowlist and IPs |

## Daily pilot monitoring (Stage 2)

Record in `LAUNCH_PROGRESS.md`:

- Upload failure count / rate
- Processing errors (top codes)
- Aggregate storage under `/data/marketplace`
- Webhook failure count (if purchases enabled)
- Forbidden/401 spikes

## Incident: cross-account access defect

1. Halt launch — set purchases off, uploads off, clear allowlist.
2. Preserve logs and audit rows.
3. Take down affected listings.
4. Notify SUP owner + security; do not delete evidence.
5. No Stage advance until root cause closed.
