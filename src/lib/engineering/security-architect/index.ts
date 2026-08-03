import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiArchitectureDecision } from "../api-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import { scoreAuthStrategies } from "./auth";
import {
  buildMigrationPath,
  buildThreatModel,
  buildTradeoffs,
  recommendApiSecurity,
  recommendAuthorization,
  recommendCompliance,
  recommendDataProtection,
  recommendEncryption,
  recommendIdentity,
  recommendInfrastructure,
  recommendSecrets,
} from "./recommend";
import { analyzeSecuritySignals } from "./signals";
import type { SecurityArchitectureDecision } from "./types";
import { validateSecurityArchitecture } from "./validate";

export function buildSecurityArchitectureDecision(input: {
  sessionId: string;
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  databaseArchitecture: DatabaseArchitectureDecision;
  apiArchitecture: ApiArchitectureDecision;
  previous: SecurityArchitectureDecision | null;
}): SecurityArchitectureDecision {
  for (const [label, status] of [
    ["Software Architect", input.softwareArchitecture.status],
    ["Backend Architect", input.backendArchitecture.status],
    ["Database Architect", input.databaseArchitecture.status],
    ["API Architect", input.apiArchitecture.status],
  ] as const) {
    if (status !== "approved") {
      throw new Error(
        `Security Architect requires an approved ${label} decision.`,
      );
    }
  }

  const createdAt = new Date().toISOString();
  const signals = analyzeSecuritySignals(input);
  const comparison = scoreAuthStrategies(signals);
  const strategy = comparison[0].strategy;
  const authentication = {
    strategy,
    comparison,
    primary: strategy,
    alternatives: comparison.slice(1, 4).map((c) => c.strategy),
    rationale: `${strategy} scored ${comparison[0].total}/100 given backend auth (${signals.backendAuthStrategies.join(", ") || "none"}) and API style ${signals.apiStyle}`,
  };
  const authorization = recommendAuthorization(signals);
  const identity = recommendIdentity(signals);
  const secrets = recommendSecrets(signals);
  const encryption = recommendEncryption(signals);
  const apiSecurity = recommendApiSecurity(signals);
  const dataProtection = recommendDataProtection(signals);
  const infrastructure = recommendInfrastructure(signals);
  const compliance = recommendCompliance(signals);
  const threatModel = buildThreatModel(signals);
  const tradeoffs = buildTradeoffs(strategy);
  const migrationPath = buildMigrationPath(strategy);

  const architectureValidation = validateSecurityArchitecture({
    strategy,
    comparison,
    signals,
    authzModels: authorization.models,
    encryptionControls: encryption.controls,
    apiSecurityControls: apiSecurity.controls,
    dataProtectionControls: dataProtection.controls,
    secretsPractices: secrets.practices,
    infrastructureControls: infrastructure.controls,
    complianceFrameworks: compliance.frameworks,
  });

  const riskScore = clamp(
    18 +
      architectureValidation.filter((v) => v.severity === "error").length * 16 +
      architectureValidation.filter((v) => v.severity === "warning").length * 6 +
      threatModel.findings.filter((f) => f.severity === "critical").length * 12 +
      threatModel.findings.filter((f) => f.severity === "high").length * 8 +
      (signals.prefersMicroservices ? 5 : 0) +
      signals.complianceHints.length * 3,
  );

  const confidence = clamp(
    comparison[0].total -
      architectureValidation.filter((v) => v.severity === "error").length * 12 -
      (comparison[1]
        ? Math.max(0, 6 - (comparison[0].total - comparison[1].total))
        : 0),
  );

  const decision = `${strategy} · ${authorization.primary} · ${compliance.primary}`;
  const rationale = [
    authentication.rationale,
    authorization.rationale,
    encryption.rationale,
  ].join(" ");

  const evidence = [
    `Upstream: SA=${signals.softwarePatterns.join("+")}, BE auth=${signals.backendAuthStrategies.join("|") || "n/a"}, DB=${signals.database}, API=${signals.apiStyle}`,
    `${signals.entityCount} entities / ${signals.useCaseCount} use cases / auth FR hits=${signals.authRequirementCount}`,
    `PII=${signals.piiRequirementCount}, payment=${signals.paymentRequirementCount}, health=${signals.healthRequirementCount}`,
    `Compliance hints: ${signals.complianceHints.join(", ") || "none"}`,
    `Auth ranking: ${comparison
      .slice(0, 3)
      .map((c) => `${c.strategy}=${c.total}`)
      .join(", ")}`,
  ];

  return {
    id: input.previous?.id ?? `SEC-${input.sessionId.slice(0, 8)}`,
    sessionId: input.sessionId,
    architect: "security",
    status: "draft",
    authentication,
    authorization,
    identity,
    secrets,
    encryption,
    apiSecurity,
    dataProtection,
    infrastructure,
    compliance,
    threatModel,
    decision,
    rationale,
    alternatives: comparison.slice(1, 5),
    tradeoffs,
    risks: [
      ...architectureValidation.map((v) => v.summary),
      ...threatModel.findings.map((f) => f.summary),
    ],
    confidence,
    riskScore,
    evidence,
    dependencies: [
      `software-architecture:${input.softwareArchitecture.id}`,
      `backend-architecture:${input.backendArchitecture.id}`,
      `database-architecture:${input.databaseArchitecture.id}`,
      `api-architecture:${input.apiArchitecture.id}`,
      `domain-model:${input.domainModel.id}@v${input.domainModel.version}`,
      `requirements:${input.requirements.id}@v${input.requirements.version}`,
      `use-cases:${input.useCases.id}@v${input.useCases.version}`,
    ],
    reviewNotes: [
      "Confirm IdP and tenancy boundaries before approval",
      "Re-run Security Architect if API/Backend/Database/Software decisions change",
      ...architectureValidation
        .filter((v) => v.severity === "warning")
        .slice(0, 3)
        .map((v) => v.summary),
    ],
    migrationPath,
    groundedDomainObjects: [
      ...(input.domainModel.entities ?? []).slice(0, 40).map((e) => e.id),
      ...signals.relatedContexts.map((c) => `context:${c}`),
    ],
    relatedRequirements: signals.relatedRequirements.slice(0, 80),
    relatedUseCases: signals.relatedUseCases.slice(0, 80),
    relatedContexts: signals.relatedContexts,
    signals,
    architectureValidation,
    sources: [
      { kind: "software_architecture", ref: input.softwareArchitecture.id },
      { kind: "backend_architecture", ref: input.backendArchitecture.id },
      { kind: "database_architecture", ref: input.databaseArchitecture.id },
      { kind: "api_architecture", ref: input.apiArchitecture.id },
      {
        kind: "domain_model",
        ref: `${input.domainModel.id}@v${input.domainModel.version}`,
      },
      { kind: "session", ref: input.sessionId },
    ],
    comments: input.previous?.comments ?? [],
    history: [
      ...(input.previous?.history ?? []).slice(-40),
      {
        id: crypto.randomUUID(),
        action: input.previous ? "regenerated" : "created",
        note: input.previous
          ? `Regenerated Security Architecture (${decision})`
          : `Created Security Architecture (${decision})`,
        createdAt,
      },
    ],
    version: input.previous ? input.previous.version + 1 : 1,
    createdAt: input.previous?.createdAt ?? createdAt,
    updatedAt: createdAt,
    approvedAt: null,
    supersedes: input.previous?.id ?? null,
  };
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export * from "./types";
export { analyzeSecuritySignals } from "./signals";
export { scoreAuthStrategies } from "./auth";
export { validateSecurityArchitecture } from "./validate";
