import type { FunctionalRequirement } from "@/lib/requirements";
import type { UseCase } from "@/lib/use-cases";
import type { DomainEntity, DomainField } from "./types";

type Seed = {
  key: string;
  name: string;
  kind: DomainEntity["kind"];
  match: RegExp;
  fields: DomainField[];
  lifecycle: string[];
  purpose: string;
};

const SEEDS: Seed[] = [
  {
    key: "user",
    name: "User",
    kind: "aggregate_root",
    match: /user|account|profile|auth|login|register|actor/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "email", type: "Email", required: true },
      { name: "displayName", type: "Text", required: false },
      { name: "status", type: "UserStatus", required: true },
    ],
    lifecycle: ["Guest", "Registered", "Authenticated", "Locked"],
    purpose: "Represents an identity that authenticates and acts in the system",
  },
  {
    key: "session",
    name: "Session",
    kind: "entity",
    match: /auth|login|session|sign.?in/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "userId", type: "Identifier", required: true },
      { name: "expiresAt", type: "Timestamp", required: true },
    ],
    lifecycle: ["Active", "Expired", "Revoked"],
    purpose: "Tracks authenticated access for a User",
  },
  {
    key: "project",
    name: "Project",
    kind: "aggregate_root",
    match: /project|workspace/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "name", type: "Text", required: true },
      { name: "ownerId", type: "Identifier", required: true },
      { name: "status", type: "ProjectStatus", required: true },
    ],
    lifecycle: ["Draft", "Active", "Archived"],
    purpose: "Primary work unit created and managed by users",
  },
  {
    key: "proposal",
    name: "Proposal",
    kind: "aggregate_root",
    match: /proposal|quote|estimate/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "projectId", type: "Identifier", required: true },
      { name: "status", type: "ProposalStatus", required: true },
      { name: "total", type: "Money", required: true },
    ],
    lifecycle: ["Draft", "Sent", "Approved", "Rejected"],
    purpose: "Commercial offer tied to a project engagement",
  },
  {
    key: "payment",
    name: "Payment",
    kind: "aggregate_root",
    match: /pay|billing|checkout|invoice|subscription/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "amount", type: "Money", required: true },
      { name: "status", type: "PaymentStatus", required: true },
      { name: "method", type: "Text", required: false },
    ],
    lifecycle: ["Initiated", "Authorized", "Captured", "Failed", "Refunded"],
    purpose: "Records monetary transactions for billable outcomes",
  },
  {
    key: "invoice",
    name: "Invoice",
    kind: "entity",
    match: /invoice|billing/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "proposalId", type: "Identifier", required: false },
      { name: "amount", type: "Money", required: true },
      { name: "status", type: "InvoiceStatus", required: true },
    ],
    lifecycle: ["Draft", "Issued", "Paid", "Void"],
    purpose: "Formal request for payment linked to commercial terms",
  },
  {
    key: "notification",
    name: "Notification",
    kind: "entity",
    match: /notif|alert|message/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "recipientId", type: "Identifier", required: true },
      { name: "channel", type: "Text", required: true },
      { name: "status", type: "NotificationStatus", required: true },
    ],
    lifecycle: ["Queued", "Sent", "Read", "Failed"],
    purpose: "Delivers event-driven messages to actors",
  },
  {
    key: "admin",
    name: "AdminAction",
    kind: "entity",
    match: /admin|moderate|permission|rbac|role/i,
    fields: [
      { name: "id", type: "Identifier", required: true },
      { name: "actorId", type: "Identifier", required: true },
      { name: "action", type: "Text", required: true },
      { name: "target", type: "Text", required: true },
    ],
    lifecycle: ["Requested", "Applied", "Audited"],
    purpose: "Privileged operational action over protected resources",
  },
];

const VALUE_OBJECTS: Array<{
  name: string;
  match: RegExp;
  fields: DomainField[];
}> = [
  {
    name: "Money",
    match: /pay|billing|invoice|price|budget|money/i,
    fields: [
      { name: "amount", type: "Number", required: true },
      { name: "currency", type: "Text", required: true },
    ],
  },
  {
    name: "Email",
    match: /auth|login|register|email|user|account/i,
    fields: [{ name: "value", type: "Text", required: true }],
  },
];

const ENUMS: Array<{ name: string; match: RegExp; values: string[] }> = [
  {
    name: "UserStatus",
    match: /auth|user|account|login/i,
    values: ["Guest", "Registered", "Authenticated", "Locked"],
  },
  {
    name: "ProjectStatus",
    match: /project|workspace/i,
    values: ["Draft", "Active", "Archived"],
  },
  {
    name: "PaymentStatus",
    match: /pay|billing|checkout|invoice/i,
    values: ["Initiated", "Authorized", "Captured", "Failed", "Refunded"],
  },
];

/**
 * Discover entities only when Requirements or Use Cases mention them.
 */
export function discoverEntities(
  functional: FunctionalRequirement[],
  useCases: UseCase[],
): DomainEntity[] {
  const corpus = [
    ...functional.map((r) => `${r.id} ${r.title} ${r.description}`),
    ...useCases.map(
      (u) =>
        `${u.id} ${u.name} ${u.description} ${u.mainSuccessFlow.join(" ")} ${u.businessRules.join(" ")}`,
    ),
  ].join("\n");

  const entities: DomainEntity[] = [];
  let index = 1;

  for (const seed of SEEDS) {
    if (!seed.match.test(corpus)) continue;
    const relatedRequirements = functional
      .filter((r) => seed.match.test(`${r.title} ${r.description}`))
      .map((r) => r.id);
    const relatedUseCases = useCases
      .filter((u) =>
        seed.match.test(
          `${u.name} ${u.description} ${u.mainSuccessFlow.join(" ")}`,
        ),
      )
      .map((u) => u.id);

    // Must be grounded — skip if somehow no upstream link (shouldn't happen if match on corpus)
    if (relatedRequirements.length === 0 && relatedUseCases.length === 0) {
      continue;
    }

    const owner =
      useCases.find((u) => relatedUseCases.includes(u.id))?.primaryActor ??
      "Domain";

    entities.push({
      id: `ENT-${String(index).padStart(3, "0")}`,
      name: seed.name,
      description: `${seed.name} discovered from upstream requirements/use cases`,
      purpose: seed.purpose,
      owner: /^pending|^unknown/i.test(owner) ? "Domain" : owner,
      kind: seed.kind,
      fields: seed.fields,
      validationRules: seed.fields
        .filter((f) => f.required)
        .map((f) => `${seed.name}.${f.name} is required`),
      relationshipIds: [],
      businessRuleIds: [],
      lifecycle: seed.lifecycle,
      relatedRequirements,
      relatedUseCases,
      boundedContextId: "", // filled by bounded-contexts service
    });
    index += 1;
  }

  for (const vo of VALUE_OBJECTS) {
    if (!vo.match.test(corpus)) continue;
    if (entities.some((e) => e.name === vo.name)) continue;
    const relatedRequirements = functional
      .filter((r) => vo.match.test(`${r.title} ${r.description}`))
      .map((r) => r.id);
    const relatedUseCases = useCases
      .filter((u) => vo.match.test(`${u.name} ${u.description}`))
      .map((u) => u.id);
    if (!relatedRequirements.length && !relatedUseCases.length) continue;

    entities.push({
      id: `VO-${String(index).padStart(3, "0")}`,
      name: vo.name,
      description: `Value object ${vo.name}`,
      purpose: `Immutable value used by domain entities`,
      owner: "Domain",
      kind: "value_object",
      fields: vo.fields,
      validationRules: [`${vo.name} must be well-formed`],
      relationshipIds: [],
      businessRuleIds: [],
      lifecycle: [],
      relatedRequirements,
      relatedUseCases,
      boundedContextId: "",
    });
    index += 1;
  }

  for (const en of ENUMS) {
    if (!en.match.test(corpus)) continue;
    if (entities.some((e) => e.name === en.name)) continue;
    const relatedRequirements = functional
      .filter((r) => en.match.test(`${r.title} ${r.description}`))
      .map((r) => r.id);
    const relatedUseCases = useCases
      .filter((u) => en.match.test(`${u.name} ${u.description}`))
      .map((u) => u.id);
    if (!relatedRequirements.length && !relatedUseCases.length) continue;

    entities.push({
      id: `ENUM-${String(index).padStart(3, "0")}`,
      name: en.name,
      description: `Enumeration ${en.name}`,
      purpose: `Constrained set of domain statuses/values`,
      owner: "Domain",
      kind: "enum",
      fields: en.values.map((v) => ({
        name: v,
        type: "EnumMember",
        required: true,
      })),
      validationRules: [`${en.name} must be one of: ${en.values.join(", ")}`],
      relationshipIds: [],
      businessRuleIds: [],
      lifecycle: en.values,
      relatedRequirements,
      relatedUseCases,
      boundedContextId: "",
    });
    index += 1;
  }

  // Noun fallback from FR titles when no seed matched but FRs exist
  if (entities.filter((e) => e.kind === "entity" || e.kind === "aggregate_root").length === 0) {
    for (const req of functional.slice(0, 8)) {
      const name = nounFromTitle(req.title);
      if (!name) continue;
      if (entities.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
        continue;
      }
      const relatedUseCases = useCases
        .filter((u) => u.relatedRequirements.includes(req.id))
        .map((u) => u.id);
      entities.push({
        id: `ENT-${String(index).padStart(3, "0")}`,
        name,
        description: `Entity implied by requirement ${req.id}: ${req.title}`,
        purpose: req.description.slice(0, 160) || `Support ${req.title}`,
        owner: "Domain",
        kind: "entity",
        fields: [
          { name: "id", type: "Identifier", required: true },
          { name: "name", type: "Text", required: true },
        ],
        validationRules: [`${name}.id is required`],
        relationshipIds: [],
        businessRuleIds: [],
        lifecycle: ["Created", "Active", "Closed"],
        relatedRequirements: [req.id],
        relatedUseCases,
        boundedContextId: "",
      });
      index += 1;
    }
  }

  return entities;
}

function nounFromTitle(title: string): string | null {
  const cleaned = title
    .replace(/\b(user|login|create|get|update|delete|manage|view)\b/gi, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  const raw = parts[parts.length - 1].replace(/[^a-zA-Z]/g, "");
  if (raw.length < 3) return null;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
