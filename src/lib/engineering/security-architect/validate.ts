import type {
  AuthScorecard,
  AuthStrategyChoice,
  AuthzModelChoice,
  SecuritySignals,
  SecurityValidationIssue,
} from "./types";

export function validateSecurityArchitecture(input: {
  strategy: AuthStrategyChoice;
  comparison: AuthScorecard[];
  signals: SecuritySignals;
  authzModels: AuthzModelChoice[];
  encryptionControls: string[];
  apiSecurityControls: string[];
  dataProtectionControls: string[];
  secretsPractices: string[];
  infrastructureControls: string[];
  complianceFrameworks: string[];
}): SecurityValidationIssue[] {
  const issues: SecurityValidationIssue[] = [];
  let i = 1;
  const push = (
    type: SecurityValidationIssue["type"],
    severity: SecurityValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `SAV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  const top = input.comparison[0]?.strategy;
  if (top && top !== input.strategy) {
    push(
      "missing_authentication",
      "error",
      `Selected ${input.strategy} is not the top-scored auth strategy (${top})`,
      [input.strategy, top],
    );
  }

  if (input.signals.authRequirementCount > 0 && !input.strategy) {
    push(
      "missing_authentication",
      "error",
      "Auth requirements exist but no authentication strategy was selected",
      [],
    );
  }

  if (
    (input.signals.multiTenantHint || input.signals.organizationHint) &&
    !input.authzModels.some((m) =>
      /RBAC|ABAC|Resource|Organization|Multi-Tenant/i.test(m),
    )
  ) {
    push(
      "missing_authorization",
      "error",
      "Tenancy/org demand exists without authorization models",
      input.authzModels,
    );
  }

  if (
    !input.encryptionControls.includes("In Transit") ||
    !input.encryptionControls.includes("At Rest")
  ) {
    push(
      "weak_encryption",
      "error",
      "Baseline encryption must include at rest and in transit",
      input.encryptionControls,
    );
  }

  if (
    (input.signals.piiRequirementCount > 0 ||
      input.signals.paymentRequirementCount > 0) &&
    !input.encryptionControls.includes("Field Encryption") &&
    !input.encryptionControls.includes("Tokenization")
  ) {
    push(
      "weak_encryption",
      "warning",
      "Sensitive data signals without field encryption or tokenization",
      ["encryption"],
    );
  }

  if (!input.dataProtectionControls.includes("Audit Logging")) {
    push(
      "missing_audit_logs",
      "error",
      "Audit logging is required for security architecture baseline",
      ["Audit Logging"],
    );
  }

  if (
    !input.secretsPractices.includes("Key Rotation") ||
    input.secretsPractices.every((p) => p === "Environment Secrets")
  ) {
    push(
      "secret_risk",
      "warning",
      "Secrets strategy lacks rotation or relies only on environment secrets",
      input.secretsPractices,
    );
  }

  if (
    input.signals.complianceHints.includes("GDPR") &&
    !input.complianceFrameworks.includes("GDPR")
  ) {
    push(
      "compliance_gap",
      "error",
      "GDPR signals present but compliance assessment omits GDPR",
      ["GDPR"],
    );
  }

  if (
    input.signals.healthRequirementCount > 0 &&
    !input.complianceFrameworks.includes("HIPAA")
  ) {
    push(
      "compliance_gap",
      "warning",
      "Health-domain language without HIPAA in compliance assessment",
      ["HIPAA"],
    );
  }

  if (
    input.signals.publicApiHint &&
    !input.apiSecurityControls.includes("Rate Limiting")
  ) {
    push(
      "api_security_gap",
      "error",
      "Public API surfaces require rate limiting",
      ["Rate Limiting"],
    );
  }

  if (
    input.signals.webhookHint &&
    !input.apiSecurityControls.includes("Request Signing")
  ) {
    push(
      "api_security_gap",
      "warning",
      "Webhook channels should include request signing",
      ["Request Signing"],
    );
  }

  if (
    input.signals.prefersMicroservices &&
    !input.infrastructureControls.includes("Zero Trust") &&
    !input.infrastructureControls.includes("Network Segmentation")
  ) {
    push(
      "infrastructure_risk",
      "warning",
      "Microservice topology without zero trust or network segmentation",
      input.infrastructureControls,
    );
  }

  return issues;
}
