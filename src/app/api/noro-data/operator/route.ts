import { NextRequest, NextResponse } from "next/server";
import { AuthDeniedError, requireInternalOperator } from "@/lib/auth/guards";
import { getStore } from "@/lib/noro-data/store";
import { operatorPayload } from "@/lib/noro-data/operator";

export const runtime = "nodejs";

function denied() {
  return NextResponse.json({ ok: false, code: "DENIED" }, { status: 403 });
}

export async function GET() {
  try {
    await requireInternalOperator();
  } catch (error) {
    if (error instanceof AuthDeniedError) return denied();
    throw error;
  }
  return NextResponse.json(await operatorPayload());
}

export async function POST(request: NextRequest) {
  try {
    await requireInternalOperator();
  } catch (error) {
    if (error instanceof AuthDeniedError) return denied();
    throw error;
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const store = getStore();
  const action = String(body.action ?? "");

  if (action === "kill") {
    await store.setKill(String(body.target ?? "global"), Boolean(body.on));
  }
  if (action === "reply") {
    await store.replyTicket(String(body.ticketId ?? ""), String(body.reply ?? ""));
  }
  if (action === "bootstrap_owned_network") {
    const { runDataFactory } = await import("@/lib/noro-data/owned-network/agents/factory");
    const { getOrchestrator } = await import("@/lib/noro-data/owned-network/agents/orchestrator");
    const orch = getOrchestrator();
    const sub = String(body.op ?? "run");
    if (sub === "pause") orch.pause();
    else if (sub === "resume") orch.resume();
    else if (sub === "cancel") orch.cancel(String(body.jobId ?? ""));
    else if (sub === "disable_source") orch.disableSource(String(body.sourceId ?? ""));
    else if (sub === "enable_source") orch.enableSource(String(body.sourceId ?? ""));
    else if (sub === "set_budget") orch.setDailyBudget(Number(body.dailyBudgetUsd ?? 5));
    else if (sub === "set_concurrency") orch.setConcurrency(Number(body.concurrency ?? 1));
    else {
      try {
        const result = await runDataFactory({
          reset: false,
          secLimit: Math.min(body.production === true ? 12_000 : 1000, Number(body.secLimit ?? (body.production === true ? 12_000 : 120))),
          openAlexPages: Math.min(body.production === true ? 12 : 3, Number(body.openAlexPages ?? 1)),
          openAlexPerPage: Math.min(200, Number(body.openAlexPerPage ?? 50)),
          domainEnrichment: Math.min(body.production === true ? 80 : 12, Number(body.domainEnrichment ?? 6)),
          webMetadata: Math.min(body.production === true ? 40 : 8, Number(body.webMetadata ?? 4)),
          secWebsiteLimit: Math.min(body.production === true ? 200 : 12, Number(body.secWebsiteLimit ?? 6)),
          privateCompanies: Math.min(body.production === true ? 40 : 20, Number(body.privateCompanies ?? 20)),
        });
        const { flushKnowledge } = await import("@/lib/noro-data/intelligence-persist");
        const { flushOwnedCorpus } = await import("@/lib/noro-data/owned-network/persist");
        const { prisma } = await import("@/lib/db");
        await flushKnowledge(prisma);
        await flushOwnedCorpus(prisma);
        return NextResponse.json({ owned: result, ...(await operatorPayload()) });
      } catch (error) {
        const payload = await operatorPayload();
        return NextResponse.json({
          ...payload,
          ok: false,
          error: error instanceof Error ? error.message : "owned_bootstrap_failed",
        });
      }
    }
    return NextResponse.json(await operatorPayload());
  }

  if (action === "bootstrap_intelligence") {
    const { bootstrapEcbHistory, getKnowledgeStore } = await import("@/lib/noro-data/intelligence");
    const knowledge = getKnowledgeStore();
    try {
      const result = await bootstrapEcbHistory(knowledge, { maxDays: 45 });
      const { flushKnowledge } = await import("@/lib/noro-data/intelligence-persist");
      const { prisma } = await import("@/lib/db");
      await flushKnowledge(prisma, knowledge);
      return NextResponse.json({ bootstrap: result, ...(await operatorPayload()) });
    } catch (error) {
      const payload = await operatorPayload();
      return NextResponse.json({
        ...payload,
        ok: false,
        error: error instanceof Error ? error.message : "bootstrap_failed",
      });
    }
  }

  return NextResponse.json(await operatorPayload());
}
