# SPRINT_01 — Requirements Engine Core

## Objective

Stand up Requirements Engine: versioned Requirements Package schema, ingestion of Blueprint + Blueprint Intelligence, Traceability Matrix engine, and a professional UI shell — with zero technology selection.

## Context

Upstream: Blueprint + Blueprint Intelligence (read-only).
Downstream: Engineering Brain (consumes approved Requirements Packages starting SPRINT_05).
Requirements Engine transforms knowledge into specification. It never decides technology and never generates code or prompts.

## Files

- `prisma/schema.prisma` — `RequirementsPackage`
- `src/lib/requirements/` — types, ingest, versioning, traceability, diff
- `src/lib/actions/requirements.ts` — server actions
- `src/components/brain/requirements/` — Requirements Engine UI
- `src/components/brain/BlueprintView.tsx` — additive mode toggle only
- `sprints/SPRINT_01.md` — this file

## Acceptance Criteria

- [x] Requirements Package entity with version, Blueprint version, Intelligence version, history, diff, status (Draft / Approved / Archived)
- [x] Ingestion reads Blueprint + Intelligence and creates a coherent package shell
- [x] Traceability Matrix engine flags any requirement without Blueprint + Intelligence sources
- [x] UI: Overview + Traceability (+ section placeholders); Approve / History / Export on shell
- [x] No technology selection (no Next.js/NestJS/Prisma/Docker decisions)
- [x] Interview, Business Brain, Blueprint Studio, Blueprint Intelligence unchanged
- [x] Lint, build, TypeScript, Prisma, and `npm run dev` pass

## Rules

- Additive only. Never write back upstream.
- Every future requirement must be groundable in the Traceability Matrix.
- No raw JSON in the UI.

## Coding Standards

Match Studio / Intelligence dark enterprise UI. Lazy-load panels. Deterministic transforms only.

## Expected Output

A working Requirements Engine workspace reachable from the Blueprint mode bar, with versioned packages and an operational Traceability Matrix engine.
