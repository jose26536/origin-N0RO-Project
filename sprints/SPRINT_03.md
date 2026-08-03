# SPRINT_03 — Use Cases Engine

## Status

✔ **Shipped** — verified against Master Prompt Section 5.

## Objective

Transform an approved Requirements Package into a versioned Use Cases Package: use cases, system flows, journey map, state machines, permissions matrix, sequence diagrams, coverage, and validation.

## Context

Consumes **approved Requirements Package** only (not Blueprint / Intelligence directly).  
Downstream: Domain Model Engine (SPRINT_04), then Engineering Brain (SPRINT_05) via Domain Model Package.

## Files

- `src/lib/use-cases/` — derive, flows, journey, state-machines, permissions, sequences, coverage, validation
- `src/lib/actions/use-cases.ts`
- `src/components/brain/use-cases/`
- `prisma/schema.prisma` — `UseCasesPackage`
- Mode bar entry in `BlueprintView` → **Use Cases**

## Acceptance Criteria

- [x] Every FR → ≥1 Use Case with full metadata + Related Requirements
- [x] System Flows only when grounded in requirements
- [x] Journey map, state machines, permissions, Mermaid sequences
- [x] Coverage + Validation tabs
- [x] Ten UI tabs + versioning/approve/comments/export
- [x] No technology decisions; tests/lint/build/dev green

## Rules

Never invent ungrounded flows. Never choose technologies. Never generate code.

## Coding Standards

Sibling to Requirements Engine. Deterministic services + unit tests.

## Expected Output

Working Use Cases Engine in the workspace mode bar — live at **Use Cases**.
