import type { ArchitectBundle } from "./cross-validate";
import type { DependencyReport, GovernanceVerdict } from "./types";

export function buildDependencyReport(bundle: ArchitectBundle): DependencyReport {
  const statusOf = (
    s: string,
  ): "approved" | "missing" | "draft" | "review" | "blocked" => {
    if (s === "approved") return "approved";
    if (s === "draft") return "draft";
    if (s === "review") return "review";
    return "blocked";
  };

  const nodes: DependencyReport["nodes"] = [
    {
      id: "packages",
      label: "Approved Packages",
      status: "approved",
      dependsOn: [],
    },
    {
      id: "software",
      label: "Software Architect",
      status: statusOf(bundle.software.status),
      dependsOn: ["packages"],
    },
    {
      id: "backend",
      label: "Backend Architect",
      status: statusOf(bundle.backend.status),
      dependsOn: ["software"],
    },
    {
      id: "database",
      label: "Database Architect",
      status: statusOf(bundle.database.status),
      dependsOn: ["backend"],
    },
    {
      id: "api",
      label: "API Architect",
      status: statusOf(bundle.api.status),
      dependsOn: ["backend", "database"],
    },
    {
      id: "security",
      label: "Security Architect",
      status: statusOf(bundle.security.status),
      dependsOn: ["api", "database"],
    },
    {
      id: "performance",
      label: "Performance Architect",
      status: statusOf(bundle.performance.status),
      dependsOn: ["security", "api", "database", "backend"],
    },
    {
      id: "scalability",
      label: "Scalability Architect",
      status: statusOf(bundle.scalability.status),
      dependsOn: ["performance"],
    },
  ];

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges: DependencyReport["edges"] = [];
  const broken: string[] = [];
  const missingApprovals: string[] = [];
  const invalidOrder: string[] = [];
  const unresolvedBlockers: string[] = [];

  for (const node of nodes) {
    if (node.id !== "packages" && node.status !== "approved") {
      missingApprovals.push(`${node.label} is ${node.status}, not approved`);
    }
    for (const dep of node.dependsOn) {
      const parent = byId.get(dep as typeof node.id);
      const valid = Boolean(
        parent &&
          (parent.status === "approved" || parent.id === "packages"),
      );
      edges.push({
        from: dep,
        to: node.id,
        valid,
        note: valid
          ? `${dep} → ${node.id} satisfied`
          : `${dep} → ${node.id} broken (parent not approved)`,
      });
      if (!valid) {
        broken.push(`${dep} → ${node.id}`);
        unresolvedBlockers.push(`${node.label} blocked by ${dep}`);
      }
      if (
        parent &&
        parent.status === "approved" &&
        node.status === "approved" &&
        parent.id !== "packages"
      ) {
        // order ok
      } else if (
        parent &&
        node.status === "approved" &&
        parent.status !== "approved" &&
        parent.id !== "packages"
      ) {
        invalidOrder.push(
          `${node.label} approved before dependency ${parent.label}`,
        );
      }
    }
  }

  return {
    nodes,
    edges,
    broken,
    missingApprovals,
    invalidOrder,
    unresolvedBlockers: [...new Set(unresolvedBlockers)],
  };
}

export function decideGovernance(input: {
  conflictCount: number;
  conflictErrors: number;
  conflictWarnings: number;
  missingApprovals: number;
  consistency: number;
  readiness: number;
  riskOverall: number;
}): GovernanceVerdict {
  if (input.missingApprovals > 0) return "blocked";
  if (input.conflictErrors > 0 || input.riskOverall >= 85) return "reject";
  if (input.consistency < 70) return "needs_rework";
  if (input.conflictWarnings > 0 || input.readiness < 65 || input.consistency < 85) {
    return input.conflictWarnings > 2 ? "needs_rework" : "needs_review";
  }
  return "approve";
}
