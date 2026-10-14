import { NextRequest, NextResponse } from "next/server";
import { requireInternalOperator } from "@/lib/auth/guards";
import { launchMetrics } from "@/lib/noro-data/launch-metrics";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
  try { await requireInternalOperator(); } catch { return new NextResponse("DENIED", { status: 403, headers }); }
  try {
    const metrics = await launchMetrics();
    if (request.nextUrl.searchParams.get("format") === "json") return NextResponse.json(metrics, { headers });
    const keys = Object.keys(metrics.windows[0].values) as (keyof typeof metrics.windows[0]["values"])[];
    const rows = keys.map(key => `<tr><th>${key}</th>${metrics.windows.map(w => `<td>${key === "MRR" ? "$" : ""}${w.values[key].toLocaleString("en-US")}</td>`).join("")}</tr>`).join("");
    const response = new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NORO launch metrics</title><style>body{background:#090b12;color:#eee;font:16px system-ui;margin:40px auto;padding:0 20px;max-width:1000px}table{width:100%;border-collapse:collapse}th,td{padding:16px;border-bottom:1px solid #303442;text-align:right}th:first-child{text-align:left}p{color:#adb4c7;line-height:1.6}a{color:#b8acff}</style></head><body><h1>NORO launch traction</h1><p>Updated ${metrics.generatedAt} · <a href="/internal/launch">Refresh</a></p><table><thead><tr><th>Metric</th>${metrics.windows.map(w => `<th>${w.label}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table><p>Rolling UTC windows. All time means measured launch activity since September 28, 2026, 21:50 UTC. Visitor and anonymous run windows begin with this dashboard deployment; earlier anonymous traffic is unknown.</p><p>Visitors are distinct browser IDs, excluding detected bots, proof requests and known internal/test sessions. Anonymous identity cannot be verified. Activated users completed a nonempty product result. Returning users completed a result on a later UTC day. Paid users made a verified LIVE payment in the window. MRR is the current active, paid recurring total, repeated across columns; it is not revenue earned during each window. Trials started, converted and canceled count product subscriptions in the window. Trial usage sums allowance units across products; activated trial users consumed at least one unit. Trial starts never count as paid users or MRR. TEST payments and known staff/test accounts are excluded.</p><p>This browser is now marked internal and excluded from visit and anonymous run counters. FIRST_REAL_CARD = FIRST_REAL_USER. FIRST_REAL_PAYMENT = FIRST_TRIAL_CONVERSION OR REAL CUSTOMER PAYMENT.</p></body></html>`, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
    response.cookies.set("noro_internal", "1", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 31536000 });
    return response;
  } catch { return new NextResponse("Launch metrics unavailable; no zero estimates substituted.", { status: 503, headers }); }
}
