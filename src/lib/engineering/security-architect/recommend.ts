import type {
  AuthStrategyChoice,
  AuthzModelChoice,
  SecuritySignals,
  Slice,
  ThreatFinding,
} from "./types";

export function recommendAuthorization(
  signals: SecuritySignals,
): Slice & { models: AuthzModelChoice[] } {
  const models: AuthzModelChoice[] = ["RBAC"];
  if (signals.organizationHint) models.push("Organization Roles");
  if (signals.multiTenantHint) models.push("Multi-Tenant Isolation");
  if (signals.entityCount >= 8 || signals.commandCount >= 6) {
    models.push("Resource Permissions");
  }
  if (
    signals.complianceHints.includes("HIPAA") ||
    signals.complianceHints.includes("PCI-DSS") ||
    signals.piiRequirementCount >= 3
  ) {
    models.push("ABAC");
  }
  if (signals.prefersEventDriven && signals.commandCount >= 4) {
    models.push("PBAC");
  }
  for (const m of signals.backendAuthzModels) {
    if (m === "RBAC" && !models.includes("RBAC")) models.unshift("RBAC");
    if (m === "ABAC" && !models.includes("ABAC")) models.push("ABAC");
    if (m === "Permissions" && !models.includes("Resource Permissions")) {
      models.push("Resource Permissions");
    }
  }
  const unique = [...new Set(models)];
  return {
    primary: unique.slice(0, 3).join(" + "),
    models: unique,
    alternatives: ["RBAC only", "ABAC only", "PBAC only"],
    rationale:
      "Authorization models follow tenancy, org structure, compliance pressure, and backend authz hints",
  };
}

export function recommendIdentity(signals: SecuritySignals): Slice & {
  practices: string[];
} {
  const practices = [
    "Identity Provider Strategy",
    "User Identity Model",
  ];
  if (signals.prefersMicroservices || signals.m2mHint) {
    practices.push("Service Identity", "Internal Service Authentication");
  } else {
    practices.push("Service Identity");
  }
  return {
    primary: practices.slice(0, 3).join(", "),
    practices: [...new Set(practices)],
    alternatives: ["Single local identity store", "Federated IdP only"],
    rationale:
      "Identity practices separate human and service principals based on architecture topology",
  };
}

export function recommendSecrets(signals: SecuritySignals): Slice & {
  practices: string[];
} {
  const practices = ["Key Rotation", "Secret Versioning"];
  if (
    signals.prefersMicroservices ||
    signals.complianceHints.length > 0 ||
    signals.m2mHint
  ) {
    practices.unshift("Vault", "Cloud Secret Managers");
  } else {
    practices.unshift("Environment Secrets", "Cloud Secret Managers");
  }
  return {
    primary: practices.slice(0, 3).join(", "),
    practices: [...new Set(practices)],
    alternatives: ["Environment Secrets only", "Vault only"],
    rationale:
      "Secrets strategy scales with service count and compliance demand; rotation/versioning are baseline",
  };
}

export function recommendEncryption(signals: SecuritySignals): Slice & {
  controls: string[];
} {
  const controls = ["At Rest", "In Transit", "Key Management"];
  if (signals.piiRequirementCount > 0 || signals.complianceHints.includes("GDPR")) {
    controls.push("Field Encryption");
  }
  if (
    signals.paymentRequirementCount > 0 ||
    signals.complianceHints.includes("PCI-DSS") ||
    signals.healthRequirementCount > 0
  ) {
    controls.push("Tokenization");
  }
  return {
    primary: controls.slice(0, 4).join(", "),
    controls: [...new Set(controls)],
    alternatives: ["Transit only", "Disk encryption only"],
    rationale:
      "Encryption controls escalate with PII/payment/health exposure beyond baseline at-rest/in-transit",
  };
}

export function recommendApiSecurity(signals: SecuritySignals): Slice & {
  controls: string[];
} {
  const controls = ["Rate Limiting", "CORS", "CSRF"];
  for (const c of signals.apiSecurityControls) {
    if (/rate/i.test(c)) controls.push("Rate Limiting");
    if (/replay/i.test(c)) controls.push("Replay Protection");
    if (/sign/i.test(c)) controls.push("Request Signing");
  }
  if (signals.publicApiHint) controls.push("WAF", "DDoS Protection");
  if (signals.webhookHint || signals.m2mHint) {
    controls.push("Request Signing", "Replay Protection");
  }
  if (signals.realtimeHint) controls.push("Replay Protection");
  return {
    primary: [...new Set(controls)].slice(0, 5).join(", "),
    controls: [...new Set(controls)],
    alternatives: ["mTLS edge", "IP allowlists"],
    rationale:
      "API security mirrors approved API Architect controls and public/webhook exposure",
  };
}

export function recommendDataProtection(signals: SecuritySignals): Slice & {
  controls: string[];
} {
  const controls = ["Audit Logging", "Data Retention"];
  if (signals.piiRequirementCount > 0 || signals.complianceHints.includes("GDPR")) {
    controls.push("PII Strategy", "GDPR Readiness", "Right To Be Forgotten");
  }
  if (signals.complianceHints.includes("SOC2") || signals.complianceHints.length > 0) {
    controls.push("SOC2 Readiness");
  }
  return {
    primary: controls.slice(0, 4).join(", "),
    controls: [...new Set(controls)],
    alternatives: ["Audit logging only", "Retention policy only"],
    rationale:
      "Data protection follows PII and compliance language in approved requirements",
  };
}

export function recommendInfrastructure(signals: SecuritySignals): Slice & {
  controls: string[];
} {
  const controls = ["Service Isolation"];
  if (signals.prefersMicroservices) {
    controls.push(
      "Zero Trust",
      "Network Segmentation",
      "Private Networking",
      "Bastion Strategy",
    );
  } else {
    controls.push("Private Networking", "Network Segmentation");
  }
  if (signals.complianceHints.includes("PCI-DSS") || signals.complianceHints.includes("HIPAA")) {
    controls.push("Zero Trust");
  }
  return {
    primary: controls.slice(0, 4).join(", "),
    controls: [...new Set(controls)],
    alternatives: ["Perimeter-only", "Shared network flat topology"],
    rationale:
      "Infrastructure security deepens with microservice topology and regulated data",
  };
}

export function recommendCompliance(signals: SecuritySignals): Slice & {
  frameworks: string[];
  assessment: string[];
} {
  const frameworks = [...signals.complianceHints];
  if (signals.piiRequirementCount > 0 && !frameworks.includes("GDPR")) {
    frameworks.push("GDPR");
  }
  if (signals.paymentRequirementCount > 0 && !frameworks.includes("PCI-DSS")) {
    frameworks.push("PCI-DSS");
  }
  if (signals.healthRequirementCount > 0 && !frameworks.includes("HIPAA")) {
    frameworks.push("HIPAA");
  }
  if (frameworks.length === 0) frameworks.push("SOC2");
  const assessment = frameworks.map((f) => {
    if (f === "GDPR") return "GDPR: prioritize lawful basis, retention, and erasure paths";
    if (f === "SOC2") return "SOC2: prioritize access control, audit logging, and change management";
    if (f === "ISO27001") return "ISO27001: prioritize ISMS controls and risk treatment evidence";
    if (f === "PCI-DSS") return "PCI-DSS: isolate cardholder data and minimize retention";
    if (f === "HIPAA") return "HIPAA: protect PHI with access controls, audit, and encryption";
    return `${f}: document control mapping before implementation`;
  });
  return {
    primary: frameworks.join(" + "),
    frameworks: [...new Set(frameworks)],
    assessment,
    alternatives: ["Defer formal compliance", "SOC2 only"],
    rationale:
      "Compliance frameworks are inferred only from approved requirement language and domain hints",
  };
}

export function buildThreatModel(signals: SecuritySignals): {
  primary: string;
  findings: ThreatFinding[];
  alternatives: string[];
  rationale: string;
} {
  const findings: ThreatFinding[] = [];
  let i = 1;
  const push = (
    category: ThreatFinding["category"],
    severity: ThreatFinding["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    findings.push({
      id: `THR-${String(i).padStart(3, "0")}`,
      category,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  if (signals.authRequirementCount === 0) {
    push(
      "broken_authentication",
      "high",
      "No explicit auth requirements detected — authentication surface may be underspecified",
      [],
    );
  }
  if (signals.queryCount >= 4 || signals.commandCount >= 4) {
    push(
      "injection",
      "medium",
      "Command/query volume implies injection risk at API and persistence boundaries",
      ["queries", "commands"],
    );
  }
  if (signals.multiTenantHint || signals.organizationHint) {
    push(
      "idor",
      "high",
      "Multi-tenant/org language elevates IDOR and cross-tenant access risks",
      ["tenancy"],
    );
    push(
      "privilege_escalation",
      "high",
      "Role/org structures can enable privilege escalation without strict authorization checks",
      ["authorization"],
    );
  }
  if (signals.piiRequirementCount > 0 || signals.paymentRequirementCount > 0) {
    push(
      "sensitive_data_exposure",
      "high",
      "PII/payment signals require minimizing sensitive data exposure in logs and APIs",
      ["pii"],
    );
  }
  if (signals.webhookHint || signals.publicApiHint) {
    push(
      "ssrf",
      "medium",
      "Outbound webhooks/partner callbacks introduce SSRF and callback abuse risks",
      ["webhooks"],
    );
  }
  if (signals.publicApiHint && !signals.apiSecurityControls.includes("CSRF")) {
    push(
      "csrf",
      "medium",
      "Browser-facing public APIs need CSRF protections on cookie/session flows",
      ["csrf"],
    );
  }
  if (signals.prefersMicroservices || signals.m2mHint) {
    push(
      "supply_chain",
      "medium",
      "Distributed services increase dependency and supply-chain attack surface",
      ["services"],
    );
  }
  if (findings.length === 0) {
    push(
      "broken_authentication",
      "low",
      "Baseline authn/authz threat review still required before approval",
      [],
    );
  }

  return {
    primary: findings
      .slice(0, 3)
      .map((f) => f.category.replace(/_/g, " "))
      .join(", "),
    findings,
    alternatives: ["STRIDE workshop", "OWASP ASVS mapping"],
    rationale:
      "Threat findings are derived from approved domain/API/backend signals — not scanned code",
  };
}

export function buildTradeoffs(strategy: AuthStrategyChoice) {
  const map: Record<
    string,
    { topic: string; benefit: string; cost: string }
  > = {
    JWT: {
      topic: "Stateless API auth",
      benefit: "Scales across services without shared session store",
      cost: "Revocation and token lifetime need careful policy",
    },
    OAuth2: {
      topic: "Delegated access",
      benefit: "Strong federation and third-party access patterns",
      cost: "More moving parts than local credentials",
    },
    "OpenID Connect": {
      topic: "Federated identity",
      benefit: "Enterprise SSO and verified identity claims",
      cost: "IdP dependency and claim mapping complexity",
    },
    "Magic Link": {
      topic: "Passwordless UX",
      benefit: "Fast onboarding with low credential friction",
      cost: "Email channel security and weaker enterprise federation",
    },
    "Session Authentication": {
      topic: "Server-side sessions",
      benefit: "Immediate revocation and familiar browser model",
      cost: "Sticky state and weaker fit for pure API fleets",
    },
    "API Keys": {
      topic: "Simple machine clients",
      benefit: "Easy partner integrations",
      cost: "Coarse identity and key leakage risk",
    },
    "Machine-to-Machine Authentication": {
      topic: "Service credentials",
      benefit: "Clear service identity for internal calls",
      cost: "Credential distribution and rotation overhead",
    },
  };
  return [map[strategy] ?? map.JWT];
}

export function buildMigrationPath(strategy: AuthStrategyChoice): string[] {
  return [
    "Freeze security architecture after approval before implementation sprints",
    `Adopt ${strategy} as the primary authentication strategy for new surfaces`,
    "Align authorization models with tenancy and resource ownership rules",
    "Establish secrets rotation/versioning and encryption baselines",
    "Map compliance frameworks to control evidence without deploying tooling yet",
  ];
}
