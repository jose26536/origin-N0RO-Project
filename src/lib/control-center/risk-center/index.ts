import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { ClaudePackagePayload } from "@/lib/claude-package";
import type { SprintMonitorEntry, RiskItem } from "../types";

export function buildRiskCenter(input: {
  projectSpecification: ProjectAssemblyPayload;
  claude: ClaudePackagePayload | null;
  sprints: SprintMonitorEntry[];
}): RiskItem[] {
  const risks: RiskItem[] = [];
  const spec = input.projectSpecification.specification;

  for (const v of spec.validation.filter((x) => x.severity === "error").slice(0, 8)) {
    risks.push({
      id: crypto.randomUUID(),
      severity: "high",
      area: "Specification",
      title: v.type,
      detail: v.message,
    });
  }

  for (const s of input.sprints.filter((x) => x.status === "blocked")) {
    risks.push({
      id: crypto.randomUUID(),
      severity: "high",
      area: s.layer,
      title: `${s.name} blocked`,
      detail: `Waiting on ${s.blockedBy ?? "dependency"}`,
    });
  }

  if (input.claude) {
    for (const b of input.claude.productionReadiness.blockers.slice(0, 6)) {
      risks.push({
        id: crypto.randomUUID(),
        severity: "high",
        area: "Production",
        title: "Production blocker",
        detail: b,
      });
    }
    for (const r of input.claude.reviews) {
      for (const risk of r.risks.slice(0, 2)) {
        risks.push({
          id: crypto.randomUUID(),
          severity: r.score < 50 ? "high" : r.score < 70 ? "medium" : "low",
          area: r.title,
          title: "Review risk",
          detail: risk,
        });
      }
    }
  }

  const qaLayer = input.sprints.filter((s) => s.layer === "qa");
  if (qaLayer.length && qaLayer.every((s) => s.percent < 50)) {
    risks.push({
      id: crypto.randomUUID(),
      severity: "high",
      area: "QA",
      title: "Missing Tests",
      detail: "QA sprints under 50% — Security/Performance review pending",
    });
  }

  const paymentsish = spec.modules.find((m) =>
    /pay|billing|invoice/i.test(m.name),
  );
  if (paymentsish) {
    risks.push({
      id: crypto.randomUUID(),
      severity: "high",
      area: "Payments",
      title: "High Risk domain module",
      detail: `${paymentsish.name} requires heightened security and test coverage`,
    });
  }

  return risks.slice(0, 40);
}
