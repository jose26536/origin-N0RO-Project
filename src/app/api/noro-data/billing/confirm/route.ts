import { observeConfirmedSession } from "@/lib/noro-data/behavior-request";
import { launchContracts } from "@/lib/noro-data/billing-repository";
import { billingOriginAllowed } from "@/lib/noro-data/billing-origin";
import { NextRequest, NextResponse } from "next/server";
import { confirmCheckoutSession } from "@/lib/noro-data/billing";
import { consoleSnapshot, readAccountId } from "@/lib/noro-data/console-session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!billingOriginAllowed(request)) return NextResponse.json({ ok: false, code: "origin_denied" }, { status: 403 });
  const accountId = await readAccountId();
  if (!accountId) return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { sessionId?: string; sync?: boolean };
  if (body.sync) {
    for (const contract of await launchContracts(accountId)) {
      if (contract.sessionId && contract.subscriptionId && !contract.terminal) await confirmCheckoutSession(contract.sessionId, accountId);
    }
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }
  const sessionId = String(body.sessionId ?? "").trim();
  if (!sessionId) return NextResponse.json({ ok: false, code: "missing_session" }, { status: 400 });
  const result = await confirmCheckoutSession(sessionId, accountId);
  if (result.ok) await observeConfirmedSession(sessionId, accountId, request);
  const snap = await consoleSnapshot(accountId);
  return NextResponse.json({ ...result, ...(snap ?? {}) }, { status: result.ok ? 200 : 400 });
}
