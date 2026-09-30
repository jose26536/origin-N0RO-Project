import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { readBehavior, behaviorReport } from "@/lib/noro-data/behavior-events";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const expected = Buffer.from((process.env.NORO_INTERNAL_OPERATOR_KEY || "").trim()), actual = Buffer.from(request.headers.get("x-noro-operator-key") || "");
  if (!expected.length || actual.length !== expected.length || !timingSafeEqual(actual, expected)) return NextResponse.json({ ok: false }, { status: 403, headers: { "cache-control": "no-store" } });
  const end = new Date(), start = new Date(+end - 5 * 3600000);
  try { return NextResponse.json(behaviorReport(await readBehavior(start, end), start, end), { headers: { "cache-control": "no-store" } }); }
  catch { return NextResponse.json({ ok: false, code: "report_unavailable" }, { status: 503, headers: { "cache-control": "no-store" } }); }
}
