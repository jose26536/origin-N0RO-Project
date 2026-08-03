import type { SandboxInputs, SuiteResult } from "../types";
import { check, suite } from "../build";

/** Backend → Database → API → Frontend → QA consistency. */
export function verifyPackages(input: SandboxInputs): SuiteResult {
  const checks = [];
  const layers = input.projectSpecification.specification.modules.reduce(
    (acc, m) => {
      acc[m.layer] = (acc[m.layer] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const pairs: Array<[string, boolean, string]> = [
    ["backend", Boolean(input.backendPackage) || (layers.backend ?? 0) > 0, "Backend"],
    ["database", Boolean(input.databasePackage) || (layers.database ?? 0) > 0, "Database"],
    ["api", Boolean(input.apiPackage) || (layers.api ?? 0) > 0, "API"],
    ["frontend", Boolean(input.frontendPackage) || (layers.frontend ?? 0) > 0, "Frontend"],
    ["qa", Boolean(input.qaPackage) || (layers.qa ?? 0) > 0, "QA"],
  ];

  for (const [key, ok, label] of pairs) {
    checks.push(
      check(
        `pkg-${key}`,
        "Packages",
        `${label} package consistency`,
        ok,
        ok
          ? `${label} present via package or assembled modules`
          : `${label} missing from packages and modules`,
        `packages.${key}`,
        key === "qa" || key === "frontend",
      ),
    );
  }

  const versions = input.projectSpecification.packageVersions;
  checks.push(
    check(
      "pkg-versions",
      "Packages",
      "Package version matrix present",
      Boolean(versions?.backend || versions?.database),
      versions
        ? `be=${versions.backend} db=${versions.database} api=${versions.api} fe=${versions.frontend} qa=${versions.qa}`
        : "No package version matrix",
      "projectSpecification.packageVersions",
    ),
  );

  const chainOk =
    (layers.backend ?? 0) > 0 &&
    (layers.database ?? 0) > 0 &&
    ((layers.api ?? 0) > 0 || Boolean(input.apiPackage));
  checks.push(
    check(
      "pkg-chain",
      "Packages",
      "Backend→Database→API chain matches",
      chainOk,
      `layers backend=${layers.backend ?? 0} database=${layers.database ?? 0} api=${layers.api ?? 0}`,
      "spec.modules",
    ),
  );

  return suite("packages", "Package Consistency", checks);
}
