# A-G7 — Prisma vs localStorage source of truth

This documents **current `main` behavior**. It does not describe generated-app filesystems or compiler output (those are not on this tree).

## Authoritative source

**Prisma `Project` (and related rows) is authoritative.**

`getProject(id)` in `src/lib/actions/project.ts` reads `prisma.project.findUnique({ where: { id } })`. Application phase after boot is derived from that row (`status`, then `getSalesPhase`).

## What localStorage is allowed to contain

One key only: `n0ro_project_id` (`src/lib/storage.ts`, same constant as `CLIENT_PROJECT_STORAGE_KEY`).

It stores a project id string as a **resume hint** for `/start` (`AppExperience`). It must not be treated as:

- proof of ownership;
- proof the project exists;
- a cache of interview/blueprint/invoice state.

## Conflict: stale id, no accessible Prisma row

Case: `localStorage.n0ro_project_id = "stale_proj_abc"` and `getProject` returns `null` (no row, or not returned).

`decideClientProjectPointer("stale_proj_abc", null)` → `{ action: "clear-stale", clearStorage: true }`.

`AppExperience` then:

1. `clearStoredProjectId()`;
2. does **not** throw to the customer;
3. leaves `phase` at `"welcome"`.

Customer-visible result: the welcome screen, as if they had no saved session.

If `getProject` **throws**, the `catch` also clears storage (same customer-visible welcome screen).

## When they agree

Stored id + Prisma row → hydrate: draft resumes interview; `analysing` shows analysis; otherwise `getSalesPhase` selects preview / proposal / building.

## What was not changed

Precedence was already clear-and-welcome. This gate extracted `decideClientProjectPointer` so the conflict is testable, and wired `AppExperience` through that helper without changing the rule.
