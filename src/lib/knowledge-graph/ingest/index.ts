import type {
  KnowledgeEdge,
  KnowledgeGraphInputs,
  KnowledgeNode,
} from "../types";

type BlockCategory =
  | "Authentication"
  | "Payments"
  | "Notifications"
  | "Users"
  | "Dashboard"
  | "Admin"
  | "Billing"
  | "Search"
  | "AI"
  | "Storage"
  | "Other";

/** Extract knowledge nodes/edges from the current project's pipeline artifacts. */
export function ingestProjectKnowledge(input: KnowledgeGraphInputs): {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
} {
  const now = new Date().toISOString();
  const nodes: KnowledgeNode[] = [];
  const edges: KnowledgeEdge[] = [];
  const pid = input.projectId;
  const pname = input.startupName;

  const projectNodeId = `proj:${pid}`;
  nodes.push({
    id: projectNodeId,
    kind: "project",
    label: pname,
    projectId: pid,
    projectName: pname,
    refs: [],
    tags: ["project"],
    successScore: input.controlCenter?.snapshot.readiness.overall ?? null,
    metadata: {
      specVersion: input.projectSpecification?.version ?? null,
    },
    createdAt: now,
    updatedAt: now,
  });

  const spec = input.projectSpecification?.specification;
  if (spec) {
    for (const mod of spec.modules) {
      const id = `mod:${pid}:${mod.id}`;
      const category = classifyBlock(mod.name);
      nodes.push({
        id,
        kind: "module",
        label: mod.name,
        projectId: pid,
        projectName: pname,
        refs: [mod.id, mod.sourceId],
        tags: [mod.layer, category, ...tokenize(mod.name)],
        successScore: null,
        metadata: {
          layer: mod.layer,
          purpose: mod.purpose.slice(0, 200),
          category,
        },
        createdAt: now,
        updatedAt: now,
      });
      edges.push({
        id: `e:${projectNodeId}:${id}`,
        kind: "belongs_to",
        from: id,
        to: projectNodeId,
        weight: 1,
        projectId: pid,
        note: "Module belongs to project",
        createdAt: now,
      });
      for (const dep of mod.dependencies) {
        edges.push({
          id: `e:dep:${id}:${dep}`,
          kind: "depends_on",
          from: id,
          to: `mod:${pid}:${dep}`,
          weight: 1,
          projectId: pid,
          note: "Module dependency from Project Specification",
          createdAt: now,
        });
      }
    }

    for (const e of spec.dependencies.edges.slice(0, 200)) {
      edges.push({
        id: `e:spec:${e.id}`,
        kind: "depends_on",
        from: e.from.startsWith("ASM-") ? `mod:${pid}:${e.from}` : e.from,
        to: e.to.startsWith("ASM-") ? `mod:${pid}:${e.to}` : e.to,
        weight: 1,
        projectId: pid,
        note: e.reason,
        createdAt: now,
      });
    }
  }

  const sa = input.engineeringSession?.softwareArchitecture;
  if (sa) {
    for (const pattern of sa.decision ?? []) {
      const id = `arch:${pid}:${slug(pattern)}`;
      nodes.push({
        id,
        kind: "architecture_decision",
        label: pattern,
        projectId: pid,
        projectName: pname,
        refs: [sa.id],
        tags: ["architecture", ...tokenize(pattern)],
        successScore: sa.confidence ?? null,
        metadata: {
          status: sa.status,
          rationale: (sa.rationale ?? "").slice(0, 240),
        },
        createdAt: now,
        updatedAt: now,
      });
      edges.push({
        id: `e:${projectNodeId}:${id}`,
        kind: "implements",
        from: projectNodeId,
        to: id,
        weight: 1,
        projectId: pid,
        note: "Architecture decision on project",
        createdAt: now,
      });
    }
  }

  if (input.claudePackage) {
    for (const review of input.claudePackage.reviews) {
      const id = `claude:${pid}:${review.id}`;
      nodes.push({
        id,
        kind: "claude_review",
        label: review.title,
        projectId: pid,
        projectName: pname,
        refs: [review.id],
        tags: ["claude", "review", ...tokenize(review.title)],
        successScore: review.score,
        metadata: {
          findingCount: review.findings.length,
          riskCount: review.risks.length,
        },
        createdAt: now,
        updatedAt: now,
      });
      edges.push({
        id: `e:rev:${id}`,
        kind: "reviewed_by",
        from: projectNodeId,
        to: id,
        weight: 1,
        projectId: pid,
        note: "Claude principal review",
        createdAt: now,
      });
      for (const risk of review.risks.slice(0, 5)) {
        const rid = `bug:${pid}:${slug(risk).slice(0, 40)}`;
        nodes.push({
          id: rid,
          kind: "bug",
          label: risk.slice(0, 120),
          projectId: pid,
          projectName: pname,
          refs: [review.id],
          tags: ["risk", "claude"],
          successScore: 0,
          metadata: { fromReview: review.title },
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    for (const b of input.claudePackage.productionReadiness.blockers) {
      nodes.push({
        id: `qa-rej:${pid}:${slug(b).slice(0, 40)}`,
        kind: "qa_rejection",
        label: b.slice(0, 140),
        projectId: pid,
        projectName: pname,
        refs: [],
        tags: ["qa", "blocker"],
        successScore: 0,
        metadata: {},
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (input.cursorPackage) {
    for (const sprint of input.cursorPackage.sprints) {
      const sid = `sprint:${pid}:${sprint.id}`;
      nodes.push({
        id: sid,
        kind: "sprint",
        label: sprint.name,
        projectId: pid,
        projectName: pname,
        refs: [sprint.id],
        tags: ["cursor", sprint.layer],
        successScore: null,
        metadata: { layer: sprint.layer, order: sprint.order },
        createdAt: now,
        updatedAt: now,
      });
    }
    // Cursor mistakes inferred from recovery remaining + failed-like history notes
    for (const h of input.cursorPackage.history) {
      if (/fail|error|missing|reject/i.test(h.note)) {
        nodes.push({
          id: `cursor-err:${pid}:${h.id}`,
          kind: "cursor_mistake",
          label: h.note.slice(0, 160),
          projectId: pid,
          projectName: pname,
          refs: [h.id],
          tags: ["cursor", "mistake"],
          successScore: 0,
          metadata: { action: h.action },
          createdAt: h.createdAt,
          updatedAt: now,
        });
      }
    }
  }

  if (input.githubPackage) {
    for (const m of input.githubPackage.milestones) {
      nodes.push({
        id: `gh-ms:${pid}:${m.id}`,
        kind: "github_issue",
        label: m.title,
        projectId: pid,
        projectName: pname,
        refs: [m.id],
        tags: ["github", "milestone"],
        successScore: null,
        metadata: { description: m.description.slice(0, 200) },
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (input.controlCenter) {
    for (const risk of input.controlCenter.snapshot.risks.slice(0, 20)) {
      if (risk.severity === "high") {
        nodes.push({
          id: `cc-risk:${pid}:${risk.id}`,
          kind: "bug",
          label: `${risk.area}: ${risk.title}`,
          projectId: pid,
          projectName: pname,
          refs: [risk.id],
          tags: ["control-center", risk.severity],
          successScore: 0,
          metadata: { detail: risk.detail.slice(0, 200) },
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    if (input.controlCenter.snapshot.readiness.overall >= 70) {
      nodes.push({
        id: `success:${pid}:readiness`,
        kind: "success",
        label: `Readiness ${input.controlCenter.snapshot.readiness.overall}%`,
        projectId: pid,
        projectName: pname,
        refs: [],
        tags: ["success"],
        successScore: input.controlCenter.snapshot.readiness.overall,
        metadata: {},
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (input.orchestrator) {
    for (const f of input.orchestrator.failures) {
      nodes.push({
        id: `orch-fail:${pid}:${f.id}`,
        kind: "cursor_mistake",
        label: `${f.packageId}: ${f.message}`.slice(0, 160),
        projectId: pid,
        projectName: pname,
        refs: [f.packageId],
        tags: ["orchestrator", "failure"],
        successScore: 0,
        metadata: {},
        createdAt: f.createdAt,
        updatedAt: now,
      });
    }
  }

  return { nodes, edges };
}

export function classifyBlock(name: string): BlockCategory {
  const n = name.toLowerCase();
  if (/auth|login|session|oidc|oauth/.test(n)) return "Authentication";
  if (/pay|stripe|payment/.test(n)) return "Payments";
  if (/notif|email|sms|push/.test(n)) return "Notifications";
  if (/user|account|profile|member/.test(n)) return "Users";
  if (/dash|analytics|metric/.test(n)) return "Dashboard";
  if (/admin|ops|backoffice/.test(n)) return "Admin";
  if (/bill|invoice|subscription/.test(n)) return "Billing";
  if (/search|index|query/.test(n)) return "Search";
  if (/\bai\b|ml|model|llm/.test(n)) return "AI";
  if (/storage|file|upload|blob|s3/.test(n)) return "Storage";
  return "Other";
}

function tokenize(label: string): string[] {
  return label
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2)
    .slice(0, 8);
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "item"
  );
}
