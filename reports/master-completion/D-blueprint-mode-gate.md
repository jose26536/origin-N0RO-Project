# Track D — gate unverified BlueprintView modes

## Distinction used (existing, not invented)

| Surface | Route | Uses BlueprintView? |
|---|---|---|
| Customer `/start` journey | `AppExperience` → `CustomerBuildDashboard` | Yes — gated |
| Operator/internal | `/internal/proposals` | **No** — unchanged |

There is no existing operator mount of `BlueprintView`. This gate does **not** add one.

## Rule

All 28 catalogued modes remain in source (`ALL_BLUEPRINT_MODES`).  
`CUSTOMER_ALLOWED_BLUEPRINT_MODES = []` because none are independently proven for new customers on current `main`.

Customer `/start` → mark-paid → `CustomerBuildDashboard` → `BlueprintView` renders the dashboard chrome plus: “Operational Blueprint modules are not available on the customer surface yet.” Navigation and mode views do not mount.

## Proof

Targeted: `npx tsx --test src/lib/brain/**/*.test.ts`

- 28 modes, 0 customer-allowed
- customer nav filter is empty
- `BlueprintView` calls the gate helpers
- `CustomerBuildDashboard` still mounts `BlueprintView`
- `/internal/proposals` still does not import `BlueprintView`
- mode string identifiers still exist in `BlueprintView.tsx` (not deleted)

**Targeted:** 4 pass / 0 fail.

**Full suite after change:** 100 pass / 19 fail. The 19 are **PRE-EXISTING** `Missing DATABASE_URL` failures (same as `origin/main`).


## Not fixed (recorded)

Server actions for those modules remain callable by `projectId` with no ownership check (A-G4). UI gating is not application-authz. Out of scope for this smallest customer-surface gate.
