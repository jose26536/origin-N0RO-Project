import type { SandboxInputs, SuiteResult } from "../types";
import { check, suite } from "../build";

/** Performance regression — growth, cycles, complexity, critical path. */
export function verifyPerformance(input: SandboxInputs): SuiteResult {
  const checks = [];
  const modules = input.projectSpecification.specification.modules;
  const edges = input.projectSpecification.specification.dependencies.edges;
  const prevModules =
    input.previousSandbox?.snapshot.suites.performance.checks.find((c) =>
      c.id.includes("module-count"),
    )?.detail.match(/(\d+)/)?.[1];
  const prevCount = prevModules ? Number(prevModules) : null;
  const growth =
    prevCount != null ? modules.length - prevCount : 0;

  checks.push(
    check(
      "perf-module-count",
      "Performance",
      "Package / module explosion",
      modules.length < 200,
      `${modules.length} modules`,
      "spec.modules.length",
    ),
  );

  checks.push(
    check(
      "perf-growth",
      "Performance",
      "Huge dependency / module growth",
      growth < 40,
      prevCount != null
        ? `Growth +${growth} since prior sandbox (${prevCount} → ${modules.length})`
        : `Baseline module count ${modules.length}`,
      "sandbox.diff.modules",
      growth >= 20,
    ),
  );

  checks.push(
    check(
      "perf-cycles",
      "Performance",
      "Circular references",
      input.projectSpecification.specification.dependencies.cycles.length === 0,
      "Cycles inflate critical path and memory pressure",
      "spec.dependencies.cycles",
    ),
  );

  const avgDeps =
    modules.length === 0
      ? 0
      : modules.reduce((a, m) => a + m.dependencies.length, 0) / modules.length;
  checks.push(
    check(
      "perf-complexity",
      "Performance",
      "Complexity growth",
      avgDeps < 8,
      `Average deps/module ${avgDeps.toFixed(2)}`,
      "spec.modules.dependencies",
      avgDeps >= 5,
    ),
  );

  const criticalPath = estimateCriticalPath(modules.length, edges.length);
  checks.push(
    check(
      "perf-critical",
      "Performance",
      "Critical path increase",
      criticalPath < 40,
      `Estimated critical path units ${criticalPath}`,
      "graph.criticalPath",
      criticalPath >= 25,
    ),
  );

  checks.push(
    check(
      "perf-memory",
      "Performance",
      "Memory estimation (architecture)",
      modules.length * 2 + edges.length < 2000,
      `Proxy memory units ${modules.length * 2 + edges.length}`,
      "estimate.memory",
    ),
  );

  return suite("performance", "Performance Regression", checks);
}

function estimateCriticalPath(moduleCount: number, edgeCount: number): number {
  return Math.round(Math.sqrt(moduleCount) * 2 + edgeCount * 0.15);
}
