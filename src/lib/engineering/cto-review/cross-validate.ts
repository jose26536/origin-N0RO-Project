import type { ApiArchitectureDecision } from "../api-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type {
  PerformanceArchitectureDecision,
  ScalabilityArchitectureDecision,
} from "../performance-architect/types";
import type { SecurityArchitectureDecision } from "../security-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import type { CrossValidationPair } from "./types";

export type ArchitectBundle = {
  software: SoftwareArchitectureDecision;
  backend: BackendArchitectureDecision;
  database: DatabaseArchitectureDecision;
  api: ApiArchitectureDecision;
  security: SecurityArchitectureDecision;
  performance: PerformanceArchitectureDecision;
  scalability: ScalabilityArchitectureDecision;
};

export function buildCrossValidation(
  bundle: ArchitectBundle,
): CrossValidationPair[] {
  const pairs: CrossValidationPair[] = [];
  let i = 1;
  const push = (
    from: CrossValidationPair["from"],
    to: CrossValidationPair["to"],
    status: CrossValidationPair["status"],
    summary: string,
    refs: string[] = [],
  ) => {
    pairs.push({
      id: `XV-${String(i).padStart(3, "0")}`,
      from,
      to,
      status,
      summary,
      refs,
    });
    i += 1;
  };

  const sa = bundle.software.decision ?? [];
  const micro = sa.includes("Microservices");
  const monolith = sa.includes("Modular Monolith");

  // Software → Backend
  if (micro && /express|fastapi|flask/i.test(bundle.backend.framework)) {
    push(
      "software",
      "backend",
      "warning",
      `Microservices posture with ${bundle.backend.framework} may under-serve multi-service boundaries`,
      [bundle.backend.framework],
    );
  } else {
    push(
      "software",
      "backend",
      "aligned",
      `Backend ${bundle.backend.framework} is consistent with software patterns ${sa.join(" + ") || "baseline"}`,
      [bundle.backend.framework],
    );
  }

  // Backend → Database
  if (
    micro &&
    (bundle.database.database === "SQLite" ||
      bundle.database.orm.choice === "Raw SQL")
  ) {
    push(
      "backend",
      "database",
      "conflict",
      `Distributed software/backend posture conflicts with ${bundle.database.database} / ${bundle.database.orm.choice}`,
      [bundle.database.database, bundle.database.orm.choice],
    );
  } else {
    push(
      "backend",
      "database",
      "aligned",
      `Database ${bundle.database.database} aligns with backend ${bundle.backend.framework}`,
      [bundle.database.database],
    );
  }

  // Database → API
  if (
    bundle.api.pagination.strategy === "Offset" &&
    bundle.performance.capacity.requestsPerSecond >= 40 &&
    bundle.performance.signals.listHeavyHint
  ) {
    push(
      "database",
      "api",
      "warning",
      "Offset pagination under list-heavy peak load may stress database reads",
      [bundle.api.pagination.strategy],
    );
  } else {
    push(
      "database",
      "api",
      "aligned",
      `API ${bundle.api.apiStyle} / ${bundle.api.pagination.strategy} fits persistence posture`,
      [bundle.api.apiStyle],
    );
  }

  // API → Security
  const apiAuthish = bundle.api.security.controls.some((c) =>
    /JWT|OAuth|API Keys|Signed/i.test(c),
  );
  if (bundle.security.signals.authRequirementCount > 0 && !apiAuthish) {
    push(
      "api",
      "security",
      "conflict",
      "Security auth demand exists but API security controls omit credential strategies",
      bundle.api.security.controls,
    );
  } else if (
    bundle.security.authentication.strategy === "Session Authentication" &&
    bundle.api.apiStyle.includes("gRPC")
  ) {
    push(
      "api",
      "security",
      "warning",
      "Session authentication is a weak fit for gRPC-oriented API surfaces",
      [bundle.security.authentication.strategy, bundle.api.apiStyle],
    );
  } else {
    push(
      "api",
      "security",
      "aligned",
      `Security ${bundle.security.authentication.strategy} aligns with API controls`,
      [bundle.security.authentication.strategy],
    );
  }

  // Security → Performance
  if (
    bundle.security.riskScore >= 70 &&
    bundle.performance.riskScore >= 70
  ) {
    push(
      "security",
      "performance",
      "warning",
      "Elevated security and performance risk scores compound operational exposure",
      [
        `sec=${bundle.security.riskScore}`,
        `perf=${bundle.performance.riskScore}`,
      ],
    );
  } else {
    push(
      "security",
      "performance",
      "aligned",
      "Security and performance risk envelopes are within mutual tolerance",
      [],
    );
  }

  // Performance → Scalability
  const hasHorizontal = bundle.scalability.scaling.strategies.some((s) =>
    /Horizontal|Auto Scaling|Multi Region/i.test(s),
  );
  if (
    bundle.performance.signals.nfrScalabilityCount > 0 &&
    !hasHorizontal &&
    !monolith
  ) {
    push(
      "performance",
      "scalability",
      "conflict",
      "Performance scale NFRs lack matching horizontal/auto scaling strategies",
      bundle.scalability.scaling.strategies,
    );
  } else if (
    micro &&
    !bundle.scalability.scaling.strategies.includes("Horizontal Scaling")
  ) {
    push(
      "performance",
      "scalability",
      "warning",
      "Microservices software decision without explicit horizontal scaling strategy",
      ["Microservices"],
    );
  } else {
    push(
      "performance",
      "scalability",
      "aligned",
      `Scalability ${bundle.scalability.scaling.primary} matches capacity ${bundle.performance.capacity.summary}`,
      [],
    );
  }

  // Backend auth ↔ Security auth soft alignment
  const backendAuth = bundle.backend.authentication.strategies.join("|");
  const secAuth = bundle.security.authentication.strategy;
  if (
    backendAuth.includes("JWT") &&
    secAuth !== "JWT" &&
    secAuth !== "OAuth2" &&
    secAuth !== "OpenID Connect"
  ) {
    push(
      "backend",
      "security",
      "warning",
      `Backend auth (${backendAuth}) diverges from Security primary (${secAuth})`,
      [backendAuth, secAuth],
    );
  } else {
    push(
      "backend",
      "security",
      "aligned",
      "Backend and Security authentication strategies are coherent",
      [backendAuth, secAuth],
    );
  }

  // Cache alignment Database ↔ Performance
  if (
    bundle.database.cache.choice === "No Cache" &&
    bundle.performance.cache.options.some((o) =>
      /Redis|Valkey|Query Cache/i.test(o),
    )
  ) {
    push(
      "database",
      "performance",
      "warning",
      "Database Architect chose No Cache while Performance recommends a cache stack",
      [bundle.database.cache.choice, bundle.performance.cache.primary],
    );
  } else {
    push(
      "database",
      "performance",
      "aligned",
      "Cache posture is consistent across Database and Performance decisions",
      [bundle.database.cache.choice],
    );
  }

  return pairs;
}
