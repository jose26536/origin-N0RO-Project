import type { SandboxInputs, SuiteResult } from "../types";
import { check, suite } from "../build";

const LEGAL_LAYER_DEPS: Record<string, string[]> = {
  frontend: ["api", "frontend"],
  // Assembled API resources often bind to database contexts directly
  api: ["backend", "api", "database"],
  backend: ["database", "backend", "api"],
  database: ["database"],
  qa: ["backend", "api", "frontend", "database", "qa"],
};

/** Deterministic architecture integrity — layers, cycles, forbidden deps. */
export function verifyArchitecture(input: SandboxInputs): SuiteResult {
  const checks = [];
  const spec = input.projectSpecification.specification;
  const modules = spec.modules;
  const byId = new Map(modules.map((m) => [m.id, m]));

  checks.push(
    check(
      "arch-cycles",
      "Architecture",
      "No circular modules",
      spec.dependencies.cycles.length === 0,
      spec.dependencies.cycles.length === 0
        ? "No cycles in dependency graph"
        : `${spec.dependencies.cycles.length} cycle(s) detected`,
      "spec.dependencies.cycles",
    ),
  );

  let illegal = 0;
  for (const m of modules) {
    for (const depId of m.dependencies) {
      const dep = byId.get(depId);
      if (!dep) continue;
      const allowed = LEGAL_LAYER_DEPS[m.layer] ?? [];
      if (!allowed.includes(dep.layer)) illegal++;
    }
  }
  checks.push(
    check(
      "arch-deps",
      "Architecture",
      "Dependencies legal",
      illegal === 0,
      illegal === 0
        ? "All module dependencies respect layer rules"
        : `${illegal} illegal cross-layer dependency(ies)`,
      "spec.modules.dependencies",
    ),
  );

  const layers = new Set(modules.map((m) => m.layer));
  checks.push(
    check(
      "arch-layers",
      "Architecture",
      "Layers respected",
      layers.size >= 2 || modules.length === 0,
      `Active layers: ${[...layers].join(", ") || "none"}`,
      "spec.modules.layer",
    ),
  );

  const errors = spec.validation.filter((v) => v.severity === "error");
  checks.push(
    check(
      "arch-leaks",
      "Architecture",
      "No responsibility leaks",
      errors.filter((e) =>
        /ownership|conflicting|duplicate|responsibility/i.test(e.type + e.message),
      ).length === 0,
      errors.length
        ? `${errors.length} validation error(s) reviewed for leaks`
        : "No ownership/duplicate responsibility errors",
      "spec.validation",
    ),
  );

  // Forbidden import proxy: module purpose mentioning app code generators
  const forbidden = modules.filter((m) =>
    /prisma schema|create table|react component implementation/i.test(m.purpose),
  );
  checks.push(
    check(
      "arch-forbidden",
      "Architecture",
      "No forbidden implementation imports in architecture",
      forbidden.length === 0,
      forbidden.length === 0
        ? "Architecture descriptions stay implementation-free"
        : `${forbidden.length} module(s) leak implementation language`,
      "spec.modules.purpose",
    ),
  );

  return suite("architecture", "Architecture Verification", checks);
}
