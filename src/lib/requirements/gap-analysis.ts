import type {
  FunctionalRequirement,
  GapAnalysis,
  GapItem,
  NonFunctionalRequirement,
  SourceInventoryItem,
} from "./types";

/**
 * Report-only gap analysis. Never invents substitute requirements or features.
 */
export function analyzeGaps(input: {
  functional: FunctionalRequirement[];
  nonFunctional: NonFunctionalRequirement[];
  sourceInventory: SourceInventoryItem[];
}): GapAnalysis {
  const items: GapItem[] = [];
  const frText = input.functional
    .map((r) => `${r.title} ${r.description}`)
    .join(" ")
    .toLowerCase();
  const nfrText = input.nonFunctional
    .map((r) => `${r.category} ${r.title} ${r.measurableTarget}`)
    .join(" ")
    .toLowerCase();

  const has = (re: RegExp) => re.test(frText) || re.test(nfrText);

  pushIf(
    items,
    !has(/auth|login|register|sign.?in/),
    "Features",
    "No authentication-related functional requirement present in the package.",
    [],
  );
  pushIf(
    items,
    !has(/dashboard|home screen|overview page/),
    "Pages",
    "No dashboard/home page capability called out among functional requirements.",
    [],
  );
  pushIf(
    items,
    !has(/api|endpoint|webhook/),
    "APIs",
    "No API/endpoint-oriented requirement language found in the package.",
    [],
  );
  pushIf(
    items,
    !has(/role|admin|permission|rbac/),
    "Roles",
    "No role model requirement detected among functional requirements.",
    [],
  );
  pushIf(
    items,
    !has(/permission|authorize|access control/),
    "Permissions",
    "No explicit permissions / access-control requirement detected.",
    [],
  );
  pushIf(
    items,
    !has(/persist|database|storage|data model|entity/),
    "Data",
    "No persistence/data-model requirement language found.",
    [],
  );
  pushIf(
    items,
    !has(/integrat|webhook|third.?party|stripe|email|oauth/),
    "Integrations",
    "No integration requirement detected in the current package.",
    [],
  );
  pushIf(
    items,
    !input.nonFunctional.some(
      (r) => /security/i.test(r.category) && /\d/.test(r.measurableTarget),
    ),
    "Security",
    "No Security NFR with a numeric measurable target is present.",
    input.nonFunctional.filter((r) => /security/i.test(r.category)).map((r) => r.id),
  );
  pushIf(
    items,
    !has(/monitor|observab|logging|error tracking/),
    "Monitoring",
    "No monitoring/observability requirement detected.",
    [],
  );
  pushIf(
    items,
    !has(/deploy|release|uptime|availability|hosting/),
    "Deployment",
    "No deployment/availability requirement detected.",
    [],
  );

  // Incomplete NFRs (no number) — absence of measurable quality, not a invented feature
  for (const nfr of input.nonFunctional) {
    if (/\d/.test(nfr.measurableTarget)) continue;
    items.push({
      id: `gap-nfr-${nfr.id}`,
      area: "Security",
      observation: `${nfr.id} (${nfr.title}) lacks a numeric measurable target.`,
      relatedRequirementIds: [nfr.id],
    });
  }

  // Source inventory absences (report only)
  for (const src of input.sourceInventory.filter((s) => !s.present)) {
    items.push({
      id: `gap-src-${src.ref}`,
      area: "Features",
      observation: `Upstream source missing at ingestion: ${src.label} (${src.layer}/${src.section}).`,
      relatedRequirementIds: [],
    });
  }

  // Fix area tagging for non-security incomplete NFRs
  const normalized = items.map((item) => {
    if (!item.id.startsWith("gap-nfr-")) return item;
    const nfr = input.nonFunctional.find((r) => item.relatedRequirementIds.includes(r.id));
    if (!nfr) return item;
    const area = mapCategoryToArea(nfr.category);
    return { ...item, area };
  });

  return { items: normalized };
}

function mapCategoryToArea(category: string): GapItem["area"] {
  if (/security/i.test(category)) return "Security";
  if (/observ|monitor|log/i.test(category)) return "Monitoring";
  if (/deploy|avail/i.test(category)) return "Deployment";
  if (/scalab|performance/i.test(category)) return "APIs";
  return "Features";
}

function pushIf(
  items: GapItem[],
  condition: boolean,
  area: GapItem["area"],
  observation: string,
  relatedRequirementIds: string[],
) {
  if (!condition) return;
  items.push({
    id: `gap-${area.toLowerCase()}-${items.length + 1}`,
    area,
    observation,
    relatedRequirementIds,
  });
}
