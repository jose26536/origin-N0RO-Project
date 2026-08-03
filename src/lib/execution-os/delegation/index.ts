import type { DelegationOrder, ExecutionOsInputs } from "../types";

/** Automatic delegation to specialized review workers. */
export function buildDelegations(input: ExecutionOsInputs): DelegationOrder[] {
  const orders: DelegationOrder[] = [];
  const claude = input.claudePackage;
  if (!claude) return orders;
  const at = claude.updatedAt;
  const blob = claude.reviews
    .map((r) => `${r.title}\n${r.findings.join("\n")}\n${r.risks.join("\n")}`)
    .join("\n");

  if (/security/i.test(blob)) {
    orders.push({
      id: crypto.randomUUID(),
      reason: "Need security review",
      fromWorker: "claude",
      toWorker: "security",
      specialty: "security",
      automatic: true,
      status: "assigned",
      at,
    });
  }
  if (/perf|performance/i.test(blob)) {
    orders.push({
      id: crypto.randomUUID(),
      reason: "Need performance review",
      fromWorker: "claude",
      toWorker: "performance",
      specialty: "performance",
      automatic: true,
      status: "assigned",
      at,
    });
  }
  if (/\bapi\b/i.test(blob)) {
    orders.push({
      id: crypto.randomUUID(),
      reason: "Need API review",
      fromWorker: "claude",
      toWorker: "api",
      specialty: "api",
      automatic: true,
      status: "assigned",
      at,
    });
  }

  // Knowledge graph: Claude always requests better security → run Security first
  const kg = input.knowledgeGraph?.snapshot.insights ?? [];
  if (
    kg.some((i) => /security/i.test(i.title + i.detail)) &&
    !orders.some((o) => o.specialty === "security")
  ) {
    orders.push({
      id: crypto.randomUUID(),
      reason: "Knowledge Graph: Claude always requests better security — run Security first",
      fromWorker: "supervisor",
      toWorker: "security",
      specialty: "security",
      automatic: true,
      status: "queued",
      at: new Date().toISOString(),
    });
  }

  return orders;
}
