import type {
  CoverageAnalysis,
  CoverageCategory,
  CoverageCategoryResult,
  FunctionalRequirement,
  NonFunctionalRequirement,
  BusinessConstraint,
  TechnicalConstraint,
  Assumption,
} from "./types";

const CATEGORY_EXPECTATIONS: Record<
  CoverageCategory,
  { signals: RegExp[]; expectedTopics: string[] }
> = {
  Business: {
    signals: [/business|pricing|budget|customer|market|value/i],
    expectedTopics: [
      "Business value stated on FRs",
      "Budget / commercial constraint",
      "Customer or market context",
    ],
  },
  Security: {
    signals: [/auth|security|rbac|permission|encrypt|token|password/i],
    expectedTopics: [
      "Authentication requirement",
      "Authorization / roles",
      "Security NFR with numeric target",
    ],
  },
  Performance: {
    signals: [/performance|latency|response time|throughput|p95/i],
    expectedTopics: ["Latency / response-time NFR", "Performance measurement method"],
  },
  Scalability: {
    signals: [/scalab|concurrent|throughput|horizontal|capacity/i],
    expectedTopics: ["Concurrency / capacity target", "Scalability NFR"],
  },
  UX: {
    signals: [/ux|ui|dashboard|page|screen|navigation|accessibility/i],
    expectedTopics: ["User-facing feature FRs", "UX / accessibility consideration"],
  },
  API: {
    signals: [/api|endpoint|webhook|graphql|rest/i],
    expectedTopics: ["API-facing requirement", "Integration / contract constraint"],
  },
  Database: {
    signals: [/data|database|persist|storage|schema|entity/i],
    expectedTopics: ["Persistence-related FR", "Data constraint or assumption"],
  },
  Deployment: {
    signals: [/deploy|hosting|release|environment|uptime|availability/i],
    expectedTopics: ["Deployment / availability NFR", "Hosting or release constraint"],
  },
  QA: {
    signals: [/test|qa|acceptance|regression|quality/i],
    expectedTopics: [
      "Acceptance criteria on FRs",
      "Testability scores populated",
      "Validation method on NFRs",
    ],
  },
};

export function analyzeCoverage(input: {
  functional: FunctionalRequirement[];
  nonFunctional: NonFunctionalRequirement[];
  businessConstraints: BusinessConstraint[];
  technicalConstraints: TechnicalConstraint[];
  assumptions: Assumption[];
}): CoverageAnalysis {
  const corpus = [
    ...input.functional.map(
      (r) =>
        `${r.id} ${r.title} ${r.description} ${r.businessValue} ${r.acceptanceCriteria.join(" ")}`,
    ),
    ...input.nonFunctional.map(
      (r) =>
        `${r.id} ${r.category} ${r.title} ${r.description} ${r.measurableTarget} ${r.validationMethod}`,
    ),
    ...input.businessConstraints.map((c) => `${c.id} ${c.category} ${c.statement}`),
    ...input.technicalConstraints.map((c) => `${c.id} ${c.category} ${c.statement}`),
    ...input.assumptions.map((a) => `${a.id} ${a.statement}`),
  ].join("\n");

  const categories: CoverageCategoryResult[] = (
    Object.keys(CATEGORY_EXPECTATIONS) as CoverageCategory[]
  ).map((category) => {
    const spec = CATEGORY_EXPECTATIONS[category];
    const present: string[] = [];
    const missing: string[] = [];
    const factors: string[] = [];

    const matched = spec.signals.some((re) => re.test(corpus));
    if (matched) {
      present.push(`${category} signals found in package text`);
      factors.push("Keyword/signal match against package corpus");
    } else {
      missing.push(`No ${category.toLowerCase()} signals in current package`);
      factors.push("No matching signals in FR/NFR/constraints corpus");
    }

    // Topic-level checks
    for (const topic of spec.expectedTopics) {
      const topicHit = topicCovered(category, topic, input);
      if (topicHit) present.push(topic);
      else missing.push(topic);
    }

    const total = Math.max(present.length + missing.length, 1);
    const percent = Math.round((present.length / total) * 100);
    return { category, percent, present, missing, factors };
  });

  const overallPercent = Math.round(
    categories.reduce((s, c) => s + c.percent, 0) / categories.length,
  );

  return { categories, overallPercent };
}

function topicCovered(
  category: CoverageCategory,
  topic: string,
  input: {
    functional: FunctionalRequirement[];
    nonFunctional: NonFunctionalRequirement[];
    businessConstraints: BusinessConstraint[];
    technicalConstraints: TechnicalConstraint[];
  },
): boolean {
  if (category === "Business") {
    if (topic.includes("Business value")) {
      return input.functional.some(
        (r) => r.businessValue && !/^unknown|^pending/i.test(r.businessValue),
      );
    }
    if (topic.includes("Budget")) {
      return input.businessConstraints.some((c) =>
        /budget|pricing|price/i.test(c.category + c.statement),
      );
    }
    return input.businessConstraints.length > 0 || input.functional.length > 0;
  }
  if (category === "Security") {
    if (topic.includes("Authentication")) {
      return (
        input.functional.some((r) => /auth|login|register/i.test(r.title)) ||
        input.nonFunctional.some((r) => /security|auth/i.test(r.category + r.title))
      );
    }
    if (topic.includes("Authorization")) {
      return input.functional.some((r) =>
        /role|rbac|permission|admin/i.test(r.title + r.description),
      );
    }
    return input.nonFunctional.some(
      (r) => /security/i.test(r.category) && /\d/.test(r.measurableTarget),
    );
  }
  if (category === "QA") {
    if (topic.includes("Acceptance")) {
      return input.functional.some((r) =>
        r.acceptanceCriteria.some((c) => !/^pending/i.test(c)),
      );
    }
    if (topic.includes("Testability")) {
      return input.functional.some((r) => r.testabilityScore.value > 0);
    }
    return input.nonFunctional.some(
      (r) => r.validationMethod && !/^pending/i.test(r.validationMethod),
    );
  }
  if (category === "Performance") {
    return input.nonFunctional.some((r) =>
      /performance|latency/i.test(r.category + r.title + r.measurableTarget),
    );
  }
  if (category === "Scalability") {
    return input.nonFunctional.some((r) =>
      /scalab|concurrent|capacity/i.test(r.category + r.title + r.measurableTarget),
    );
  }
  if (category === "UX") {
    return input.functional.some((r) =>
      /dashboard|page|ui|ux|screen|profile/i.test(r.title + r.description),
    );
  }
  if (category === "API") {
    return (
      input.functional.some((r) => /api|endpoint|webhook/i.test(r.title + r.description)) ||
      input.technicalConstraints.some((c) => /integrat|api/i.test(c.statement))
    );
  }
  if (category === "Database") {
    return input.functional.some((r) =>
      /persist|data|storage|record|entity/i.test(r.title + r.description + r.postconditions.join(" ")),
    );
  }
  if (category === "Deployment") {
    return (
      input.nonFunctional.some((r) =>
        /deploy|availability|uptime/i.test(r.category + r.title),
      ) ||
      input.technicalConstraints.some((c) => /host|deploy/i.test(c.statement))
    );
  }
  return false;
}
