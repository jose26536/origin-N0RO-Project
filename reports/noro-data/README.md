# NORO Data — cycle 2026-09-06

This directory is the living output of the v2 master operating loop.

**Product framing:** NORO Data is NORO's second standalone product. The App Factory is an internal customer, not the justification.

**This cycle unblocked:** Stage 1 (repo access). Stages 2–9 ran as a real cited pass. Stage 10 is a sandbox implementation against the V1 spec. Stages 11–17 are instrumented, not launched.

**Milestone #1:** 0 / 10 real external paying API customers.

Canonical process: [MASTER-OPERATING-LOOP.md](./MASTER-OPERATING-LOOP.md)

| Stage | Output | Gate this cycle |
|---|---|---|
| 1 Platform audit | [current-platform-audit.md](./current-platform-audit.md) | Passed — repo accessed 2026-09-06 |
| 2 Signal intake | [backlog.md](./backlog.md) | Continuous |
| 3 Scoring | [api-market-map.md](./api-market-map.md) | FX, geo.ip, web.extract, weather above threshold; search/social deferred |
| 4–5 Source + legal | [source-map.md](./source-map.md) | V1 sources A–D only |
| 6 Economics | [unit-economics.md](./unit-economics.md) | Margin floor is a placeholder policy |
| 7 Architecture | [architecture.md](./architecture.md) | DataProvider contract added; no public breaking change |
| 8 Console & commerce | [console-and-commerce.md](./console-and-commerce.md) | Informs spec; Stripe not live |
| 9 V1 spec | [v1-product.md](./v1-product.md) | 5 endpoints. Product Owner human sign-off still outstanding |
| 10 Implementation | `src/lib/noro-data/` + consoles | Tests passing; sandbox only |
| 11 Acquisition | [developer-acquisition.md](./developer-acquisition.md) | Calendar drafted; nothing published |
| 12–16 | support / expansion / metrics files | Instrumented at zero traffic |
| 17 Portfolio | [decision-table.md](./decision-table.md) | First row |
