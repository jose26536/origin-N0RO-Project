import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { RequirementsPackagePayload } from "@/lib/requirements";
import type { UseCasesPackagePayload } from "@/lib/use-cases";
import type { ApiArchitectureDecision } from "../api-architect/types";
import type { BackendArchitectureDecision } from "../backend-architect/types";
import type { DatabaseArchitectureDecision } from "../database-architect/types";
import type { SoftwareArchitectureDecision } from "../software-architect/types";
import type { SecuritySignals } from "./types";

export function analyzeSecuritySignals(input: {
  domainModel: DomainModelPackagePayload;
  requirements: RequirementsPackagePayload;
  useCases: UseCasesPackagePayload;
  softwareArchitecture: SoftwareArchitectureDecision;
  backendArchitecture: BackendArchitectureDecision;
  databaseArchitecture: DatabaseArchitectureDecision;
  apiArchitecture: ApiArchitectureDecision;
}): SecuritySignals {
  const dm = input.domainModel;
  const functional = input.requirements.functional ?? [];
  const nonFunctional = input.requirements.nonFunctional ?? [];
  const useCases = input.useCases.useCases ?? [];
  const corpus = [
    ...functional.map((f) => `${f.title} ${f.description}`),
    ...nonFunctional.map((n) => `${n.title} ${n.description}`),
    ...useCases.map((u) => `${u.name} ${u.description}`),
  ].join(" ");
  const patterns = input.softwareArchitecture.decision ?? [];

  const complianceHints = [
    /gdpr|privacy|pii|right to be forgotten|data subject/i.test(corpus)
      ? "GDPR"
      : null,
    /soc\s*2|soc2|trust service/i.test(corpus) ? "SOC2" : null,
    /iso\s*27001|iso27001/i.test(corpus) ? "ISO27001" : null,
    /pci|payment card|cardholder/i.test(corpus) ? "PCI-DSS" : null,
    /hipaa|phi|protected health|ehr|patient/i.test(corpus) ? "HIPAA" : null,
  ].filter((x): x is string => Boolean(x));

  return {
    entityCount: (dm.entities ?? []).filter(
      (e) => e.kind === "entity" || e.kind === "aggregate_root",
    ).length,
    relationshipCount: (dm.relationships ?? []).length,
    useCaseCount: useCases.length,
    commandCount: (dm.commands ?? []).length,
    queryCount: (dm.queries ?? []).length,
    eventCount: (dm.events ?? []).length,
    boundedContextCount: (dm.boundedContexts ?? []).length,
    authRequirementCount: [...functional, ...useCases].filter((x) =>
      /auth|login|oauth|jwt|sso|sign[- ]?in|permission|role/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    piiRequirementCount: [...functional, ...useCases, ...nonFunctional].filter(
      (x) =>
        /pii|personal data|email|phone|address|gdpr|privacy/i.test(
          `${"title" in x ? x.title : "name" in x ? x.name : ""} ${x.description}`,
        ),
    ).length,
    paymentRequirementCount: [...functional, ...useCases].filter((x) =>
      /payment|billing|card|checkout|pci/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    healthRequirementCount: [...functional, ...useCases].filter((x) =>
      /patient|phi|hipaa|clinical|ehr|health record/i.test(
        `${"title" in x ? x.title : x.name} ${x.description}`,
      ),
    ).length,
    multiTenantHint: /tenant|multi-tenant|workspace isolation|org isolation/i.test(
      corpus,
    ),
    organizationHint: /organization|org role|team role|workspace/i.test(corpus),
    m2mHint:
      /machine[- ]to[- ]machine|service account|m2m|internal api key/i.test(
        corpus,
      ) ||
      input.backendArchitecture.authentication.strategies.includes("M2M") ||
      input.apiArchitecture.security.controls.includes("Signed Requests"),
    publicApiHint:
      /public api|partner api|external client|openapi|third[- ]party/i.test(
        corpus,
      ) || input.apiArchitecture.apiStyle.includes("REST"),
    webhookHint:
      input.apiArchitecture.events.channels.includes("Webhooks") ||
      /webhook/i.test(corpus),
    realtimeHint:
      input.apiArchitecture.apiStyle.includes("WebSocket") ||
      input.apiArchitecture.events.channels.some((c) =>
        /websocket|sse/i.test(c),
      ),
    complianceHints: [...new Set(complianceHints)],
    prefersMicroservices: patterns.includes("Microservices"),
    prefersEventDriven:
      patterns.includes("Event Driven") || patterns.includes("Event Sourcing"),
    backendAuthStrategies: [
      ...input.backendArchitecture.authentication.strategies,
    ],
    backendAuthzModels: [...input.backendArchitecture.authorization.models],
    apiSecurityControls: [...input.apiArchitecture.security.controls],
    apiStyle: input.apiArchitecture.apiStyle,
    database: input.databaseArchitecture.database,
    relatedRequirements: functional.map((f) => f.id),
    relatedUseCases: useCases.map((u) => u.id),
    relatedContexts: (dm.boundedContexts ?? []).map((c) => c.name),
    softwarePatterns: [...patterns],
  };
}
