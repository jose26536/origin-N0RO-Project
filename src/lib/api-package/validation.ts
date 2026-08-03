import type {
  ApiContractSpec,
  ApiResourceSpec,
  ApiValidationIssue,
  SecuritySurfaceSpec,
  VersioningStrategySpec,
} from "./types";

export function validateApiPackage(input: {
  resources: ApiResourceSpec[];
  contracts: ApiContractSpec[];
  cycles: string[][];
  unusedCommandIds: string[];
  unusedQueryIds: string[];
  security: SecuritySurfaceSpec;
  versioning: VersioningStrategySpec;
  prerequisitesOk: boolean;
  missingPrerequisites: string[];
}): ApiValidationIssue[] {
  const issues: ApiValidationIssue[] = [];

  if (!input.prerequisitesOk) {
    for (const miss of input.missingPrerequisites) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "missing_prerequisite",
        message: `Missing approved prerequisite: ${miss}`,
        resourceId: null,
      });
    }
  }

  if (input.resources.length === 0) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "missing_resource",
      message: "No API resources discovered from Domain Model entities/contexts.",
      resourceId: null,
    });
  }

  for (const cycle of input.cycles) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "circular_integration",
      message: `Circular resource integration: ${cycle.join(" → ")}`,
      resourceId: cycle[0] ?? null,
    });
  }

  for (const id of input.unusedCommandIds) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "warning",
      type: "unused_command",
      message: `Command ${id} is not linked to any API resource`,
      resourceId: null,
    });
  }

  for (const id of input.unusedQueryIds) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "warning",
      type: "unused_query",
      message: `Query ${id} is not linked to any API resource`,
      resourceId: null,
    });
  }

  for (const resource of input.resources) {
    if (!resource.ownerContextId || resource.ownerContextName === "Unknown") {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "invalid_ownership",
        message: `Resource ${resource.name} has invalid ownership`,
        resourceId: resource.id,
      });
    }
    const resourceContracts = input.contracts.filter(
      (c) => c.resourceId === resource.id,
    );
    for (const kind of ["input", "output", "error", "validation"] as const) {
      if (!resourceContracts.some((c) => c.kind === kind)) {
        issues.push({
          id: crypto.randomUUID(),
          severity: "error",
          type: "broken_contract",
          message: `Resource ${resource.name} missing ${kind} contract`,
          resourceId: resource.id,
        });
      }
    }
  }

  if (
    !input.security.authenticationFlow ||
    input.security.scopes.length === 0
  ) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "missing_security",
      message: "Security surface incomplete (authentication/scopes)",
      resourceId: null,
    });
  }

  if (!input.versioning.policy) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "missing_version_strategy",
      message: "API version strategy missing",
      resourceId: null,
    });
  }

  return issues;
}
