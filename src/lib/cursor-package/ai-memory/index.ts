import type {
  AiMemoryPack,
  CursorPackageInputs,
} from "../types";

/** AI memory before every sprint — mistakes, QA, Claude, KG, architecture. */
export function buildAiMemoryPack(input: CursorPackageInputs): AiMemoryPack {
  const previousMistakes: string[] = [];
  const qaFeedback: string[] = [];
  const claudeFeedback: string[] = [];
  const knowledgeGraphHints: string[] = [];
  const architectureRules: string[] = [];

  for (const h of input.knowledgeGraph?.snapshot.experienceHints.slice(0, 20) ?? []) {
    previousMistakes.push(h.pastFailure);
    if (h.prevention) knowledgeGraphHints.push(h.prevention);
  }
  for (const i of input.knowledgeGraph?.snapshot.insights.slice(0, 10) ?? []) {
    knowledgeGraphHints.push(`${i.title}: ${i.detail}`);
  }

  for (const b of input.claudePackage?.productionReadiness.blockers.slice(0, 15) ?? []) {
    claudeFeedback.push(b);
    qaFeedback.push(b);
  }
  for (const r of input.claudePackage?.reviews.slice(0, 8) ?? []) {
    for (const f of r.findings.slice(0, 3)) claudeFeedback.push(`${r.title}: ${f}`);
    for (const risk of r.risks.slice(0, 2)) claudeFeedback.push(`Risk: ${risk}`);
  }

  for (const f of input.sandbox?.snapshot.feedback.slice(0, 15) ?? []) {
    qaFeedback.push(`${f.to}: ${f.issue} → ${f.requiredFix}`);
    if (f.to === "cursor") previousMistakes.push(f.issue);
  }

  for (const layer of input.projectSpecification.specification.architecture.layers) {
    architectureRules.push(
      `${layer.name}: ${layer.responsibilities.slice(0, 3).join("; ")}`,
    );
  }
  architectureRules.push(
    "Never invent modules absent from Project Specification",
    "Respect Backend → Database → API → Frontend → QA",
  );

  if (previousMistakes.length === 0) {
    previousMistakes.push("No prior mistakes recorded — follow sprint verification pack");
  }

  return {
    previousMistakes: unique(previousMistakes),
    qaFeedback: unique(qaFeedback),
    claudeFeedback: unique(claudeFeedback),
    knowledgeGraphHints: unique(knowledgeGraphHints),
    architectureRules: unique(architectureRules),
  };
}

export function formatAiMemoryMarkdown(memory: AiMemoryPack): string {
  return [
    "# AI Memory",
    "",
    "Read before every sprint. Cursor must internalize this context.",
    "",
    "## Previous mistakes",
    ...memory.previousMistakes.map((x) => `- ${x}`),
    "",
    "## QA feedback",
    ...(memory.qaFeedback.length
      ? memory.qaFeedback.map((x) => `- ${x}`)
      : ["- (none)"]),
    "",
    "## Claude feedback",
    ...(memory.claudeFeedback.length
      ? memory.claudeFeedback.map((x) => `- ${x}`)
      : ["- (none)"]),
    "",
    "## Knowledge Graph hints",
    ...(memory.knowledgeGraphHints.length
      ? memory.knowledgeGraphHints.map((x) => `- ${x}`)
      : ["- (none)"]),
    "",
    "## Architecture rules",
    ...memory.architectureRules.map((x) => `- ${x}`),
  ].join("\n");
}

function unique(arr: string[]): string[] {
  return [...new Set(arr.filter(Boolean))];
}
