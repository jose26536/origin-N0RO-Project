import type {
  FunctionalRequirement,
  NonFunctionalRequirement,
  RequirementPriority,
  ScoreBreakdown,
  ScoreLevel,
} from "./types";

const STORY_POINTS: Record<ScoreLevel, number | "unknown"> = {
  low: 3,
  medium: 5,
  high: 8,
  unknown: "unknown",
};

const DEV_TIME: Record<ScoreLevel, string> = {
  low: "1–2 days",
  medium: "3–5 days",
  high: "1–2 weeks",
  unknown: "unknown",
};

export function enrichFunctionalRequirement(
  req: Omit<
    FunctionalRequirement,
    | "businessValue"
    | "complexity"
    | "complexityFactors"
    | "risk"
    | "riskFactors"
    | "actors"
    | "triggers"
    | "preconditions"
    | "postconditions"
    | "estimatedStoryPoints"
    | "estimatedDevelopmentTime"
    | "testabilityScore"
    | "dependencies"
  > & { dependencies?: string[] },
  allTitles: Array<{ id: string; title: string; priority: RequirementPriority }>,
): FunctionalRequirement {
  const text = `${req.title} ${req.description}`.toLowerCase();
  const complexityFactors: string[] = [];
  let complexityScore = 1;

  if (/auth|payment|billing|oauth|rbac|encrypt/.test(text)) {
    complexityScore += 2;
    complexityFactors.push("Security-sensitive domain (+2)");
  }
  if (/integrat|webhook|third.?party|api gateway/.test(text)) {
    complexityScore += 1;
    complexityFactors.push("External integration surface (+1)");
  }
  if (/dashboard|analytics|report|realtime|stream/.test(text)) {
    complexityScore += 1;
    complexityFactors.push("Data-heavy or realtime UX (+1)");
  }
  if ((req.acceptanceCriteria?.length ?? 0) >= 4) {
    complexityScore += 1;
    complexityFactors.push("Broad acceptance surface (+1)");
  }
  if (complexityFactors.length === 0) {
    complexityFactors.push("Baseline feature scope (no elevating signals)");
  }

  const complexity: ScoreLevel =
    complexityScore >= 4 ? "high" : complexityScore >= 2 ? "medium" : "low";

  const riskFactors: string[] = [];
  let riskScore = 0;
  if (req.priority === "P0") {
    riskScore += 2;
    riskFactors.push("P0 priority elevates delivery risk (+2)");
  }
  if (/payment|pii|password|token|admin/.test(text)) {
    riskScore += 2;
    riskFactors.push("Sensitive data or privileged access (+2)");
  }
  if (complexity === "high") {
    riskScore += 1;
    riskFactors.push("High complexity correlated risk (+1)");
  }
  if (riskFactors.length === 0) {
    riskFactors.push("No elevated risk signals detected");
  }
  const risk: ScoreLevel =
    riskScore >= 4 ? "high" : riskScore >= 2 ? "medium" : "low";

  const actors = inferActors(text);
  const triggers = inferTriggers(text, req.title);
  const preconditions =
    actors[0] === "unknown"
      ? ["pending — actor identity not stated in requirement text"]
      : [`${actors[0]} is permitted to access the capability`];
  const postconditions = [
    `${req.title} outcome is persisted or presented as specified`,
    "User receives clear success or failure feedback",
  ];

  const dependencies = inferDependencies(req.id, text, allTitles);
  const testabilityScore = scoreTestability(req.acceptanceCriteria ?? [], text);

  const businessValue =
    req.priority === "P0"
      ? "High — critical path capability"
      : req.priority === "P1"
        ? "Medium — important for MVP completeness"
        : req.priority === "P2"
          ? "Moderate — deferrable without blocking core journey"
          : "Low — nice-to-have";

  return {
    ...req,
    dependencies,
    businessValue,
    complexity,
    complexityFactors,
    risk,
    riskFactors,
    actors,
    triggers,
    preconditions,
    postconditions,
    acceptanceCriteria: req.acceptanceCriteria?.length
      ? req.acceptanceCriteria
      : ["pending — acceptance criteria not yet specified"],
    estimatedStoryPoints: STORY_POINTS[complexity],
    estimatedDevelopmentTime: DEV_TIME[complexity],
    testabilityScore,
  };
}

export function enrichNonFunctionalRequirement(
  req: Omit<
    NonFunctionalRequirement,
    | "metric"
    | "target"
    | "measurementMethod"
    | "risk"
    | "riskFactors"
    | "validationMethod"
    | "owner"
    | "monitoringStrategy"
  > & { measurableTarget?: string; target?: string },
): NonFunctionalRequirement {
  const measurable =
    req.measurableTarget ||
    req.target ||
    "pending — measurable target missing";
  const hasNumber = /\d/.test(measurable);
  const metric = extractMetric(measurable, req.category);
  const target = measurable;

  const riskFactors: string[] = [];
  let riskScore = 0;
  if (!hasNumber) {
    riskScore += 2;
    riskFactors.push("No numeric target — NFR incomplete (+2)");
  }
  if (/security|availability|compliance/i.test(req.category)) {
    riskScore += 1;
    riskFactors.push("High-stakes NFR category (+1)");
  }
  if (req.priority === "P0") {
    riskScore += 1;
    riskFactors.push("P0 NFR (+1)");
  }
  if (riskFactors.length === 0) {
    riskFactors.push("Baseline NFR risk");
  }
  const risk: ScoreLevel =
    riskScore >= 3 ? "high" : riskScore >= 2 ? "medium" : "low";

  return {
    ...req,
    measurableTarget: measurable,
    metric,
    target,
    measurementMethod: hasNumber
      ? inferMeasurementMethod(req.category)
      : "pending — define measurement once target is numeric",
    risk,
    riskFactors,
    validationMethod: hasNumber
      ? "Automated check + periodic manual review"
      : "pending",
    owner: "pending — assign product/engineering owner",
    monitoringStrategy: hasNumber
      ? inferMonitoring(req.category)
      : "pending — monitoring undefined until target exists",
  };
}

function inferActors(text: string): string[] {
  if (/admin/.test(text)) return ["Admin", "Authenticated user"];
  if (/auth|login|register|password/.test(text)) return ["Guest", "Registered user"];
  if (/customer|buyer|seller/.test(text)) return ["Customer"];
  if (/user|profile|account/.test(text)) return ["Authenticated user"];
  return ["unknown"];
}

function inferTriggers(text: string, title: string): string[] {
  if (/login|sign.?in/.test(text)) return ["User submits credentials"];
  if (/register|sign.?up/.test(text)) return ["User submits registration form"];
  if (/notif/.test(text)) return ["Domain event requiring user attention"];
  if (/dashboard/.test(text)) return ["User opens dashboard route"];
  return [`User initiates ${title}`];
}

function inferDependencies(
  id: string,
  text: string,
  all: Array<{ id: string; title: string; priority: RequirementPriority }>,
): string[] {
  const deps: string[] = [];
  for (const other of all) {
    if (other.id === id) continue;
    const otherTitle = other.title.toLowerCase();
    if (
      /profile|dashboard|notif|billing|project/.test(text) &&
      /auth|login|account|session/.test(otherTitle)
    ) {
      deps.push(other.id);
    }
    if (/dashboard/.test(text) && /profile|project/.test(otherTitle)) {
      deps.push(other.id);
    }
    if (/notif/.test(text) && /dashboard|project|auth/.test(otherTitle)) {
      deps.push(other.id);
    }
  }
  return [...new Set(deps)];
}

function scoreTestability(
  criteria: string[],
  text: string,
): ScoreBreakdown {
  const factors: ScoreBreakdown["factors"] = [];
  let value = 40;
  const count = criteria.filter((c) => !/^pending/i.test(c)).length;
  const criteriaBoost = Math.min(count * 12, 36);
  value += criteriaBoost;
  factors.push({
    label: "Acceptance criteria count",
    contribution: criteriaBoost,
    note: `${count} concrete criterion(s)`,
  });
  if (/\d+%|\d+ms|\d+s|within \d/.test([...criteria, text].join(" "))) {
    value += 12;
    factors.push({
      label: "Measurable language",
      contribution: 12,
      note: "Numeric/time-bound language present",
    });
  } else {
    factors.push({
      label: "Measurable language",
      contribution: 0,
      note: "No numeric acceptance language",
    });
  }
  if (/ui|visual|look/.test(text) && !/api|data|persist/.test(text)) {
    value -= 8;
    factors.push({
      label: "UI-subjective surface",
      contribution: -8,
      note: "Harder to automate without clear states",
    });
  }
  value = Math.max(0, Math.min(100, value));
  return { value, factors };
}

function extractMetric(target: string, category: string): string {
  if (!/\d/.test(target)) return "pending";
  if (/%/.test(target)) return "percentage";
  if (/ms|latency|response/i.test(target)) return "latency";
  if (/user|concurrent/i.test(target)) return "concurrency";
  if (/uptime|availability/i.test(target)) return "availability";
  return `${category.toLowerCase()} metric`;
}

function inferMeasurementMethod(category: string): string {
  if (/security/i.test(category)) return "Auth audit + automated route protection tests";
  if (/performance/i.test(category)) return "Load test p95 latency sampling";
  if (/scalability/i.test(category)) return "Capacity test against stated concurrency";
  if (/observability/i.test(category)) return "Log/metric coverage audit";
  return "Periodic measured review against target";
}

function inferMonitoring(category: string): string {
  if (/security/i.test(category)) return "Auth failure rate + privileged action audit trail";
  if (/performance/i.test(category)) return "APM p95/p99 dashboards with alert thresholds";
  if (/observability/i.test(category)) return "Error budget burn alerts";
  return "Dashboard + threshold alerts tied to target";
}

export function enrichAllFunctional(
  items: Array<
    Omit<
      FunctionalRequirement,
      | "businessValue"
      | "complexity"
      | "complexityFactors"
      | "risk"
      | "riskFactors"
      | "actors"
      | "triggers"
      | "preconditions"
      | "postconditions"
      | "estimatedStoryPoints"
      | "estimatedDevelopmentTime"
      | "testabilityScore"
      | "dependencies"
    > & { dependencies?: string[] }
  >,
): FunctionalRequirement[] {
  const index = items.map((i) => ({
    id: i.id,
    title: i.title,
    priority: i.priority,
  }));
  return items.map((item) => enrichFunctionalRequirement(item, index));
}
