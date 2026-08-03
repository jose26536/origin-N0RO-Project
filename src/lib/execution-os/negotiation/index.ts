import type { ExecutionOsInputs, NegotiationThread } from "../types";

/** AI negotiation — Claude issue → Cursor change → Supervisor ruling. */
export function buildNegotiations(
  input: ExecutionOsInputs,
): NegotiationThread[] {
  const threads: NegotiationThread[] = [];
  const claude = input.claudePackage;
  if (!claude) return threads;

  const now = claude.updatedAt;

  for (const review of claude.reviews) {
    for (const risk of review.risks.slice(0, 3)) {
      const security = /security/i.test(risk);
      const backend = /backend|repository|api|service/i.test(risk);
      threads.push({
        id: crypto.randomUUID(),
        topic: review.title,
        initiator: "claude",
        responder: "cursor",
        issue: risk,
        proposedChange: backend
          ? "Need Backend change."
          : "Need scoped fix in current sprint.",
        supervisorRuling: security || backend
          ? "Approved. Reopen Sprint. Backend only. No frontend rebuild."
          : "Approved. Scoped fix — avoid unrelated rebuilds.",
        scope: security ? "security" : backend ? "backend_only" : "full_sprint",
        status: "approved",
        messages: [
          `Claude: I found ${risk}`,
          `Cursor: ${backend ? "Need Backend change." : "Need scoped fix."}`,
          `Supervisor: ${
            security || backend
              ? "Approved. Reopen Sprint. Backend only. No frontend rebuild."
              : "Approved. Scoped fix."
          }`,
        ],
        at: now,
      });
    }
  }

  for (const blocker of claude.productionReadiness.blockers.slice(0, 5)) {
    threads.push({
      id: crypto.randomUUID(),
      topic: "Production readiness blocker",
      initiator: "qa",
      responder: "cursor",
      issue: blocker,
      proposedChange: /repository/i.test(blocker)
        ? "Add Repository / persistence boundary"
        : "Fix blocker before GitHub RC",
      supervisorRuling: /repository|backend|security/i.test(blocker)
        ? "Approved. Reopen Sprint. Backend only. No frontend rebuild."
        : "Approved. Fix then re-run QA.",
      scope: /security/i.test(blocker)
        ? "security"
        : /api/i.test(blocker)
          ? "api"
          : "backend_only",
      status: "open",
      messages: [
        `QA: Failure — ${blocker}`,
        "Cursor: Fixing.",
        "Supervisor: Hold GitHub until QA Approved.",
      ],
      at: now,
    });
  }

  return threads;
}
