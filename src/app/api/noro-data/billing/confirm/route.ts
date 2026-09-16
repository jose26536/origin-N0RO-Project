import { NextRequest, NextResponse } from "next/server";
import { confirmCheckoutSession } from "@/lib/noro-data/billing";
import { consoleSnapshot, readAccountId } from "@/lib/noro-data/console-session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const accountId = await readAccountId();
  if (!accountId) return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { sessionId?: string };
  const sessionId = String(body.sessionId ?? "").trim();
  if (!sessionId) return NextResponse.json({ ok: false, code: "missing_session" }, { status: 400 });
  const result = await confirmCheckoutSession(sessionId, accountId);
  const snap = await consoleSnapshot(accountId);
  return NextResponse.json({ ...result, ...(snap ?? {}) }, { status: result.ok ? 200 : 400 });
}
