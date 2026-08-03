import type {
  BackendFramework,
  BackendSignals,
  BackendValidationIssue,
  FrameworkScorecard,
} from "./types";

export function validateBackendArchitecture(input: {
  framework: BackendFramework;
  comparison: FrameworkScorecard[];
  signals: BackendSignals;
  apiStyle: string;
  authStrategies: string[];
  jobSystems: string[];
  securityControls: string[];
}): BackendValidationIssue[] {
  const issues: BackendValidationIssue[] = [];
  let i = 1;
  const push = (
    type: BackendValidationIssue["type"],
    severity: BackendValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `BAV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  const top = input.comparison[0]?.framework;
  if (top && top !== input.framework) {
    push(
      "framework_mismatch",
      "error",
      `Selected ${input.framework} is not the top-scored framework (${top})`,
      [input.framework, top],
    );
  }

  if (
    input.signals.prefersDddStyle &&
    (input.framework === "Express" || input.framework === "Go Fiber") &&
    input.comparison.find((c) => c.framework === input.framework)!.criteria
      .dddCompatibility < 70
  ) {
    push(
      "ddd_violation",
      "warning",
      `${input.framework} scores low on DDD compatibility while Software Architect favors hexagonal/clean/modular styles`,
      input.signals.softwarePatterns,
    );
  }

  if (
    input.signals.prefersMicroservices &&
    (input.framework === "Laravel" || input.framework === "Express") &&
    input.signals.boundedContextCount >= 5
  ) {
    push(
      "framework_mismatch",
      "warning",
      `${input.framework} is a weak default for microservice-oriented software architecture with many contexts`,
      [input.framework, "Microservices"],
    );
  }

  if (
    (input.framework === "Spring Boot" || input.framework === "ASP.NET Core") &&
    input.signals.entityCount <= 5 &&
    input.signals.boundedContextCount <= 2 &&
    !input.signals.prefersMicroservices
  ) {
    push(
      "over_engineering",
      "warning",
      `${input.framework} may overfit a small modular domain`,
      [input.framework],
    );
  }

  if (
    input.framework === "Express" &&
    input.signals.prefersCqrs &&
    input.signals.prefersEventDriven
  ) {
    push(
      "under_engineering",
      "warning",
      "Express leaves CQRS/event structure entirely to custom conventions",
      ["CQRS", "Event Driven"],
    );
  }

  if (
    input.signals.prefersMicroservices &&
    input.signals.boundedContextCount >= 8
  ) {
    push(
      "service_explosion",
      "warning",
      "High context count with microservices risks service explosion at the backend boundary",
      input.signals.relatedContexts,
    );
  }

  if (
    input.signals.nfrPerformanceCount >= 2 &&
    input.comparison.find((c) => c.framework === input.framework)!.criteria
      .performance < 75
  ) {
    push(
      "performance_bottleneck",
      "warning",
      `${input.framework} performance score is soft relative to performance NFRs`,
      [input.framework],
    );
  }

  if (
    (input.signals.authRequirementCount > 0 ||
      input.signals.nfrSecurityCount > 0) &&
    input.authStrategies.length === 0
  ) {
    push(
      "security_weakness",
      "error",
      "Auth requirements exist but no authentication strategy was selected",
      [],
    );
  }

  if (
    input.signals.nfrSecurityCount >= 1 &&
    !input.securityControls.includes("Rate limit")
  ) {
    push(
      "security_weakness",
      "warning",
      "Security NFRs without rate limiting leave abusive traffic unchecked",
      ["Rate limit"],
    );
  }

  if (
    input.signals.prefersDddStyle &&
    input.apiStyle === "GraphQL" &&
    input.signals.commandCount >= 8
  ) {
    push(
      "missing_abstraction",
      "warning",
      "GraphQL over a command-heavy domain needs explicit application-layer command handlers",
      ["GraphQL"],
    );
  }

  if (
    input.signals.backgroundJobHint &&
    input.jobSystems.length === 1 &&
    input.jobSystems[0] === "Cron"
  ) {
    push(
      "under_engineering",
      "warning",
      "Async/job hints exist but only cron was selected",
      input.jobSystems,
    );
  }

  return issues;
}
