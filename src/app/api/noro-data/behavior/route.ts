import { NextRequest, NextResponse } from "next/server";
import { billingOriginAllowed } from "@/lib/noro-data/billing-origin";
import { recordBehaviorRequest } from "@/lib/noro-data/behavior-request";
export const runtime = "nodejs";
const allowed = new Set(["page_view", "cta_click", "product_open", "api_open", "pricing_view", "trial_click"]);
export async function POST(request: NextRequest) {
  if (!billingOriginAllowed(request)) return NextResponse.json({ ok: false }, { status: 403 });
  if (Number(request.headers.get("content-length") || 0) > 8192) return NextResponse.json({ ok: false }, { status: 413 });
  const raw = await request.text();
  if (raw.length > 8192) return NextResponse.json({ ok: false }, { status: 413 });
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  if (!Array.isArray(input) || input.length === 0 || input.length > 8 || input.some(e => !e || typeof e !== "object" || !allowed.has(e.event))) return NextResponse.json({ ok: false }, { status: 400 });
  try { await recordBehaviorRequest(request, input); return new NextResponse(null, { status: 204 }); }
  catch { return NextResponse.json({ ok: false }, { status: 503 }); }
}
