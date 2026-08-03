import type {
  ApiSignals,
  ApiStyleChoice,
  ApiStyleScorecard,
  ApiValidationIssue,
  PaginationStrategy,
  VersioningStrategy,
} from "./types";

export function validateApiArchitecture(input: {
  style: ApiStyleChoice;
  comparison: ApiStyleScorecard[];
  signals: ApiSignals;
  versioning: VersioningStrategy;
  pagination: PaginationStrategy;
  securityControls: string[];
  resourcePractices: string[];
}): ApiValidationIssue[] {
  const issues: ApiValidationIssue[] = [];
  let i = 1;
  const push = (
    type: ApiValidationIssue["type"],
    severity: ApiValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `AAV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  const top = input.comparison[0]?.style;
  if (top && top !== input.style) {
    push(
      "breaking_changes",
      "error",
      `Selected ${input.style} is not the top-scored style (${top})`,
      [input.style, top],
    );
  }

  if (
    input.style === "REST" &&
    input.signals.queryCount >= 8 &&
    input.signals.relationshipCount >= 8
  ) {
    push(
      "over_fetching",
      "warning",
      "REST on a query/relationship-heavy domain risks over-fetching without careful resource shaping",
      ["REST"],
    );
  }

  if (
    input.style === "GraphQL" &&
    input.signals.commandCount >= 8 &&
    input.signals.queryCount <= 2
  ) {
    push(
      "under_fetching",
      "warning",
      "GraphQL for a command-heavy, query-light domain may be underutilized",
      ["GraphQL"],
    );
  }

  if (
    input.style === "REST" &&
    input.signals.relationshipCount >= 10 &&
    !input.resourcePractices.includes("Nested resources") &&
    !input.resourcePractices.includes("Bulk operations")
  ) {
    push(
      "chatty_apis",
      "warning",
      "Dense relationships without nested/bulk practices invite chatty client round-trips",
      [],
    );
  }

  if (!input.versioning) {
    push(
      "missing_versioning",
      "error",
      "No API versioning strategy selected",
      [],
    );
  }

  if (
    input.pagination === "Offset" &&
    (input.signals.entityCount >= 15 || input.signals.listHeavyHint)
  ) {
    push(
      "pagination_risk",
      "warning",
      "Offset pagination is fragile for large/list-heavy domains",
      ["Offset"],
    );
  }

  if (
    input.signals.entityCount >= 8 &&
    !input.resourcePractices.includes("Resource naming")
  ) {
    push(
      "inconsistent_resources",
      "warning",
      "Multiple entities without explicit resource naming guidance risk inconsistent APIs",
      [],
    );
  }

  if (
    (input.signals.authRequirementCount > 0 ||
      input.signals.backendAuthStrategies.length > 0) &&
    !input.securityControls.some((c) =>
      /JWT|OAuth|API Keys|Signed/i.test(c),
    )
  ) {
    push(
      "security_gap",
      "error",
      "Auth demand exists but API security controls omit credential strategies",
      input.securityControls,
    );
  }

  if (
    !input.securityControls.includes("Rate Limiting") &&
    input.signals.useCaseCount >= 3
  ) {
    push(
      "security_gap",
      "warning",
      "Public/use-case rich APIs should include rate limiting",
      ["Rate Limiting"],
    );
  }

  return issues;
}
