import { NextRequest, NextResponse } from "next/server";
import { billingOriginAllowed } from "@/lib/noro-data/billing-origin";
import { readAccountId } from "@/lib/noro-data/console-session";
import { createBillingPortal } from "@/lib/noro-data/billing";
export async function POST(request: NextRequest) {
  if (!billingOriginAllowed(request)) return NextResponse.json({ ok: false, code: "origin_denied" }, { status: 403 });
  const accountId = await readAccountId();
  if (!accountId) return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  try { const result = await createBillingPortal(accountId); return NextResponse.json(result, { status: result.ok ? 200 : 400 }); }
  catch { return NextResponse.json({ ok: false, code: "billing_portal_unavailable" }, { status: 503 }); }
}
