# NORO Data — Master Operating Loop (v2)

Cycle stamp: **2026-09-06**. This is the process of record.

## Strategic reframe

NORO Data is NORO's **second standalone product**, sold to external developers and companies. The App Factory is an internal customer, not the reason the business exists.

```
NORO
├── Product 1: App Factory — Idea → Production
└── Product 2: NORO Data — Data / API / Intelligence
                (external developers & companies are the primary customer)
```

SocialCrawl is a **pattern source only** — not a clone and not a revenue promise. Process lessons baked in: stay at 3–5 V1 endpoints; acquire via content/SEO/community in parallel with build; instrument free-to-paid from day one; treat B2C→B2B as a pipeline; score support speed as a retention lever.

## Guardrails (every stage)

- Plan and validate before building. No production deploys, paid purchases, or secrets without passing the gates.
- Never claim a source is available, licensed, or priced a certain way without a primary-source citation dated within the current cycle.
- Technical access ≠ resale rights. Every capability has `accessible` and `commerciallyRedistributable`.
- Never bypass authentication, access controls, CAPTCHAs, or platform security.
- Generated apps and external customers never receive master upstream credentials — only scoped, revocable NORO Data Gateway tokens.
- Raw vs AI-inferred fields are labeled at the schema level (`fieldProvenance`).
- No revenue/margin/demand number is stated as fact unless cited or labeled `ASSUMPTION`.
- Prefer reuse of existing NORO infrastructure; prefer buy over build at low volume; prefer provider abstraction.
- Every capability is always in exactly one state: `researching | cleared | deferred | building | internal-beta | paid-beta | live | deprecated`.
- No capability is marketed or sold externally before Stage 5 legal clearance **and** Stage 9 economics both pass.

## Roles

| Role | Owns |
|---|---|
| Platform Auditor | Stage 1 |
| Market Analyst | Stages 2, 3, 4 |
| Legal/Compliance Reviewer | Stage 5 |
| SaaS Economist | Stage 6 |
| API Architect | Stages 7, 8 |
| Product Owner (V1) | Stage 9 |
| Build Lead | Stage 10 |
| Growth/Developer Marketing Lead | Stage 11 |
| Internal QA / Dogfooder | Stage 12 |
| Customer Support Lead | Stage 13–14 |
| Revenue/Conversion Owner | Stage 14 (funnel) |
| Expansion Owner | Stage 15 |
| Observability Owner | Stage 16 |
| Portfolio Reviewer | Stage 17 |

## Loop

`[1] Platform audit → [2] Signal intake → [3] Scoring & triage → [4] Source map → [5] Legal gate → [6] Unit economics → [7] Architecture fit → [8] Console & commerce → [9] V1 spec → [10] Sandbox implementation`

Stage 11 (developer acquisition) starts when Stage 9 is locked, in parallel with 10–13.

Then: `[12] Dogfood → [13] Self-serve paid beta (≥10 real paying customers) → [14] Support/retention → [15] B2C→B2B → [16] Metrics → [17] Portfolio review → back to [2]`.

Cadence: Stage 2 continuous; 3–10 batched every 2–4 weeks per candidate; Stage 17 monthly.

## Scoring (Stage 3)

```
Priority = (Demand×2 + Margin×2 + StrategicFit×1 + Defensibility×1 + Synergy
          + Proofability×1.5 − TimeToRevenue_weeks×0.5)
         − (BuildDifficulty×1 + MaintenanceRisk×1 + RedistributionRisk×2
          + UpstreamDependencyRisk×1.5)
```

Weights are a starting proposal. Reweights must be logged. Willingness-to-pay beats raw signup volume.

Implemented in `src/lib/noro-data/scoring.ts`.

## Commercial milestone

**NORO DATA MILESTONE #1 = 10 REAL EXTERNAL PAYING API CUSTOMERS.**

Not signups. Not free-tier. Not internal App Factory calls.

## This cycle's execution

See [README.md](./README.md). Repo access (blocker 1) is cleared. Live research (blocker 2) ran 2026-09-06. Portfolio policy (blocker 3) remains placeholders. First candidate set (blocker 4) is the V1 five-endpoint spec in [v1-product.md](./v1-product.md).
