import type { BlueprintPayload } from "@/lib/brain/types";
import type { ValidationIssue, ValidationReport } from "./types";

function textBlob(blueprint: BlueprintPayload): string {
  const parts = [
    blueprint.business?.businessSummary,
    blueprint.business?.businessModel,
    blueprint.business?.solution,
    blueprint.business?.marketOpportunity,
    blueprint.technical?.complexityAssessment,
    blueprint.technical?.platformStrategy,
    blueprint.architecture?.authentication,
    blueprint.architecture?.payments,
    blueprint.architecture?.storage,
    blueprint.architecture?.notifications,
    ...(blueprint.technical?.recommendedFeatures.map((f) => f.name) ?? []),
    ...(blueprint.database?.tables.map((t) => t.name) ?? []),
    ...(blueprint.api?.endpoints.map((e) => `${e.method} ${e.path}`) ?? []),
  ];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

function weeks(blueprint: BlueprintPayload): number {
  return (
    blueprint.roadmap?.phases.reduce((s, p) => s + p.durationWeeks, 0) ?? 0
  );
}

function issue(
  partial: Omit<ValidationIssue, "id" | "passed"> & { passed: boolean },
): ValidationIssue {
  return {
    id: partial.code,
    ...partial,
  };
}

export function validateBlueprint(blueprint: BlueprintPayload): ValidationReport {
  const blob = textBlob(blueprint);
  const features = blueprint.technical?.recommendedFeatures ?? [];
  const tables = blueprint.database?.tables ?? [];
  const endpoints = blueprint.api?.endpoints ?? [];
  const tableNames = tables.map((t) => t.name.toLowerCase());
  const featureNames = features.map((f) => f.name.toLowerCase());
  const paymentsText = (
    blueprint.architecture?.payments ?? ""
  ).toLowerCase();
  const authText = (
    blueprint.architecture?.authentication ?? ""
  ).toLowerCase();
  const storageText = (blueprint.architecture?.storage ?? "").toLowerCase();
  const complexity = (
    blueprint.technical?.complexityAssessment ?? ""
  ).toLowerCase();
  const totalWeeks = weeks(blueprint);

  const marketplace =
    /marketplace|two.?sided|platform marketplace|buyers? and sellers?/i.test(
      blob,
    );
  const paymentsMissing =
    !paymentsText ||
    /none|n\/a|not required|no payment/i.test(paymentsText);
  const highScale =
    /100,?000|100k|million|scale to|high traffic|enterprise scale/i.test(
      blob,
    ) ||
    (blueprint.business?.targetCustomers.length ?? 0) >= 4;
  const sqlite = /sqlite/i.test(storageText) || /sqlite/i.test(blob);
  const enterprise =
    /enterprise|high complexity|very complex|mission.?critical/i.test(
      complexity,
    );
  const aggressiveTimeline = totalWeeks > 0 && totalWeeks <= 2;
  const needsUsers =
    featureNames.some((n) => /account|auth|login|user|profile|signup/i.test(n)) ||
    (blueprint.technical?.userRoles.length ?? 0) > 0;
  const authMissing =
    !authText || /none|n\/a|no auth|not required|minimal none/i.test(authText);
  const hasUserTable = tableNames.some((n) =>
    /user|account|profile|member/.test(n),
  );
  const hasPaymentFeature = featureNames.some((n) =>
    /pay|checkout|billing|subscription|stripe|invoice/.test(n),
  );
  const hasPaymentEndpoint = endpoints.some((e) =>
    /pay|checkout|billing|subscription|stripe|invoice/.test(
      `${e.path} ${e.description}`.toLowerCase(),
    ),
  );
  const p0Count = features.filter((f) => f.priority === "P0").length;
  const sparseApi = endpoints.length > 0 && endpoints.length < Math.max(3, Math.ceil(features.length * 0.6));
  const sparseDb =
    tables.length > 0 &&
    features.length > 0 &&
    tables.length < Math.max(2, Math.ceil(features.length * 0.4));

  const checks: ValidationIssue[] = [
    issue({
      code: "MARKETPLACE_PAYMENTS",
      title: "Marketplace requires payments",
      description:
        "Business model signals a marketplace or transactional platform, but payments infrastructure is missing or marked as none.",
      severity: "critical",
      sections: ["business", "architecture", "pricing"],
      recommendation:
        "Add a payment provider (e.g. Stripe), checkout flows, and payout handling before launch.",
      passed: !(marketplace && paymentsMissing),
    }),
    issue({
      code: "SCALE_SQLITE",
      title: "Scale target vs SQLite",
      description:
        "Growth or multi-customer ambitions conflict with SQLite as primary storage.",
      severity: "high",
      sections: ["business", "architecture", "database"],
      recommendation:
        "Move to Postgres (or equivalent) with connection pooling before targeting large concurrent user bases.",
      passed: !(highScale && sqlite),
    }),
    issue({
      code: "TIMELINE_COMPLEXITY",
      title: "Timeline vs complexity",
      description: `Estimated delivery is ${totalWeeks || "unknown"} weeks while complexity reads as enterprise-grade.`,
      severity: "critical",
      sections: ["roadmap", "product", "architecture"],
      recommendation:
        "Either extend the roadmap or cut P0 scope to a credible MVP slice.",
      passed: !(aggressiveTimeline && enterprise),
    }),
    issue({
      code: "AUTH_REQUIRED",
      title: "User accounts without authentication",
      description:
        "Roles or account features are planned, but authentication is missing or insufficient.",
      severity: "critical",
      sections: ["product", "architecture", "api"],
      recommendation:
        "Define auth (session/JWT/OAuth), protect private endpoints, and add a User entity.",
      passed: !(needsUsers && authMissing),
    }),
    issue({
      code: "USER_ENTITY",
      title: "Accounts require a user entity",
      description:
        "Authentication or roles exist, but the database has no user/account table.",
      severity: "high",
      sections: ["database", "architecture"],
      recommendation:
        "Add User (and Role/Session if needed) tables with relationships to core domain entities.",
      passed: !(needsUsers && !hasUserTable && tables.length > 0),
    }),
    issue({
      code: "PAYMENTS_FEATURE_API",
      title: "Payment features need API support",
      description:
        "Payment-related features are recommended without matching API endpoints.",
      severity: "high",
      sections: ["product", "api", "architecture"],
      recommendation:
        "Add checkout, webhook, and billing endpoints aligned to the payment provider.",
      passed: !(hasPaymentFeature && !hasPaymentEndpoint && endpoints.length > 0),
    }),
    issue({
      code: "API_FEATURE_COVERAGE",
      title: "API coverage for planned features",
      description:
        "Endpoint count is thin relative to the feature set — product capabilities may lack contracts.",
      severity: "medium",
      sections: ["product", "api"],
      recommendation:
        "Map each P0/P1 feature to at least one API module and close gaps before build.",
      passed: !sparseApi,
    }),
    issue({
      code: "DB_FEATURE_COVERAGE",
      title: "Database coverage for planned features",
      description:
        "Schema is sparse relative to recommended features — persistence may be incomplete.",
      severity: "medium",
      sections: ["product", "database"],
      recommendation:
        "Derive entities from each P0 feature and ensure relationships are modeled.",
      passed: !sparseDb,
    }),
    issue({
      code: "ARCH_PRODUCT_FIT",
      title: "Architecture fit for product surface",
      description:
        "Many application pages with a minimal backend stack can create delivery and performance risk.",
      severity: "medium",
      sections: ["ux", "architecture"],
      recommendation:
        "Confirm SSR/API boundaries and caching for the heaviest journeys.",
      passed: !(
        (blueprint.product?.applicationPages.length ?? 0) >= 8 &&
        (blueprint.architecture?.backendStack.length ?? 0) <= 1
      ),
    }),
    issue({
      code: "P0_SCOPE",
      title: "P0 scope discipline",
      description: `${p0Count} P0 features detected. Excess critical scope increases timeline and budget risk.`,
      severity: "low",
      sections: ["product", "roadmap"],
      recommendation:
        "Keep P0 under ~6 items for an MVP; demote nice-to-haves to P1/P2.",
      passed: p0Count <= 8,
    }),
    issue({
      code: "AUTH_ENDPOINT_PROTECTION",
      title: "Authenticated endpoints",
      description:
        "Auth is configured but few endpoints require authentication.",
      severity: "medium",
      sections: ["api", "security"],
      recommendation:
        "Mark private routes with auth:true and document public vs protected surfaces.",
      passed: !(
        !authMissing &&
        endpoints.length >= 4 &&
        endpoints.filter((e) => e.auth).length < Math.ceil(endpoints.length * 0.3)
      ),
    }),
    issue({
      code: "NOTIFICATIONS_OPS",
      title: "Notifications strategy",
      description:
        "Product likely needs user communication, but notifications are unspecified.",
      severity: "low",
      sections: ["architecture", "product"],
      recommendation:
        "Specify email/push provider and transactional templates for core flows.",
      passed: !(
        needsUsers &&
        (!blueprint.architecture?.notifications ||
          /none|n\/a|tbd/i.test(blueprint.architecture.notifications))
      ),
    }),
  ];

  const failed = checks.filter((c) => !c.passed);
  const passed = checks.filter((c) => c.passed);
  const criticalFails = failed.filter((c) => c.severity === "critical").length;
  const warnings = failed.filter(
    (c) => c.severity === "medium" || c.severity === "low",
  ).length;
  const score = Math.round((passed.length / checks.length) * 100);
  const status =
    criticalFails > 0
      ? "critical"
      : failed.length >= 3
        ? "needs_attention"
        : "healthy";

  return {
    passed: passed.length,
    failed: failed.length,
    warnings,
    score,
    status,
    issues: checks,
  };
}
