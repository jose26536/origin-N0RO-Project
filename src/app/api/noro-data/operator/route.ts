import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/noro-data/store";
import { operatorPayload } from "@/lib/noro-data/operator";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(await operatorPayload());
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const store = getStore();
  const action = String(body.action ?? "");

  if (action === "kill") {
    await store.setKill(String(body.target ?? "global"), Boolean(body.on));
  }
  if (action === "reply") {
    await store.replyTicket(String(body.ticketId ?? ""), String(body.reply ?? ""));
  }
  if (action === "flag_expansion") {
    await store.flagExpansion(
      String(body.accountId ?? ""),
      body.flag === null ? null : (String(body.flag) as "team-shaped" | "sales-ready"),
    );
  }

  return NextResponse.json(await operatorPayload());
}
