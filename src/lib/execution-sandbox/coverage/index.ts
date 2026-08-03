import type { SandboxInputs, SuiteResult } from "../types";
import { check, suite } from "../build";

/** Requirement → Use Case → Entity → Module → Screen → API → Coverage. */
export function verifyCoverage(input: SandboxInputs): SuiteResult {
  const checks = [];
  const spec = input.projectSpecification.specification;
  const reqCount = input.requirements?.functional?.length ?? 0;
  const ucCount = input.useCases?.useCases?.length ?? 0;
  const entities = input.domainModel?.entities?.length ?? 0;
  const modules = spec.modules;
  const backend = modules.filter((m) => m.layer === "backend").length;
  const frontend = modules.filter((m) => m.layer === "frontend").length;
  const api = modules.filter((m) => m.layer === "api").length;
  const database = modules.filter((m) => m.layer === "database").length;

  checks.push(
    check(
      "cov-req",
      "Coverage",
      "Requirements present",
      reqCount > 0 || modules.length > 0,
      reqCount > 0
        ? `${reqCount} functional requirements`
        : `${modules.length} assembled modules (requirements package optional)`,
      "requirements.functional",
    ),
  );
  checks.push(
    check(
      "cov-uc",
      "Coverage",
      "Use cases linked",
      ucCount > 0 || modules.length > 0,
      ucCount > 0 ? `${ucCount} use cases` : "Use cases optional when modules assembled",
      "useCases",
    ),
  );
  checks.push(
    check(
      "cov-entity",
      "Coverage",
      "Domain entities",
      entities > 0 || database > 0,
      entities > 0
        ? `${entities} domain entities`
        : `${database} database modules`,
      "domainModel",
    ),
  );
  checks.push(
    check(
      "cov-module",
      "Coverage",
      "Modules assembled",
      modules.length > 0,
      `${modules.length} modules across layers`,
      "spec.modules",
    ),
  );
  checks.push(
    check(
      "cov-screen",
      "Coverage",
      "Screens / frontend modules",
      frontend > 0 || Boolean(input.frontendPackage),
      frontend > 0
        ? `${frontend} frontend modules`
        : input.frontendPackage
          ? "Frontend package present"
          : "No frontend modules",
      "spec.modules.frontend",
      true,
    ),
  );
  checks.push(
    check(
      "cov-api",
      "Coverage",
      "API modules",
      api > 0 || Boolean(input.apiPackage),
      api > 0 ? `${api} api modules` : input.apiPackage ? "API package present" : "No API modules",
      "spec.modules.api",
    ),
  );
  checks.push(
    check(
      "cov-chain",
      "Coverage",
      "Layer chain integrity",
      backend > 0 && database > 0,
      `backend=${backend} database=${database} api=${api} frontend=${frontend}`,
      "spec.modules.layers",
    ),
  );

  if (input.useCases?.coverage) {
    const pct = input.useCases.coverage.coveragePercent ?? 0;
    checks.push(
      check(
        "cov-pct",
        "Coverage",
        "Requirement→UseCase coverage %",
        pct >= 80,
        `Coverage ${pct}%`,
        "useCases.coverage",
        pct >= 50,
      ),
    );
  }

  return suite("coverage", "Requirement Verification", checks);
}
