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
