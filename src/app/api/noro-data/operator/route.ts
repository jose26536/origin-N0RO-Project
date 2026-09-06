import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/noro-data/store";
import { operatorPayload } from "@/lib/noro-data/operator";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(operatorPayload());
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const store = getStore();
  const action = String(body.action ?? "");

  if (action === "kill") {
    store.setKill(String(body.target ?? "global"), Boolean(body.on));
  }
  if (action === "reply") {
    store.replyTicket(String(body.ticketId ?? ""), String(body.reply ?? ""));
  }
  if (action === "flag_expansion") {
    const account = store.accounts.get(String(body.accountId ?? ""));
    if (account) {
      account.expansionFlag =
        body.flag === null ? null : (String(body.flag) as typeof account.expansionFlag);
    }
  }

  return NextResponse.json(operatorPayload());
}
