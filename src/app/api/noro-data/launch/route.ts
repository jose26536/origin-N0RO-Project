import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { NextRequest, NextResponse } from "next/server";
import {
  launchDashboard,
  recordFeedback,
  recordLaunchEvent,
  recordVisit,
} from "@/lib/noro-data/launch-telemetry";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const key = req.headers.get("x-noro-operator-key") ?? "";
  const expected = (process.env.NORO_INTERNAL_OPERATOR_KEY ?? "").trim();
  if (!expected || key !== expected) {
    return NextResponse.json({ ok: false, error: "DENIED" }, { status: 403 });
  }
  return NextResponse.json(await launchDashboard());
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  const action = String(body.action ?? "");

  if (action === "visit") {
    const pathName = String(body.path ?? "/").slice(0, 200);
    const ref = typeof body.ref === "string" ? body.ref : req.headers.get("referer") ?? undefined;
    const visit = await recordVisit({ path: pathName, ref });
    return NextResponse.json({ ok: true, id: visit.id });
  }

  if (action === "feedback") {
    const rating = Number(body.rating);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ ok: false, error: "invalid_rating" }, { status: 400 });
    }
    const row = await recordFeedback({
      rating,
      comment: typeof body.comment === "string" ? body.comment : "",
      product: String(body.product ?? "unknown"),
      accountRef: typeof body.accountRef === "string" ? body.accountRef : null,
    });
    await observeBehavior(req, "feedback_submit", String(body.product || ""), "feedback");
    return NextResponse.json({ ok: true, id: row.id });
  }

  if (action === "event") {
    const kind = String(body.kind ?? "");
    const allowed = new Set([
      "sign_in",
      "product_open",
      "first_action",
      "trial_checkout_start",
      "trial_started",
      "returning",
      "paid",
    ]);
    if (!allowed.has(kind)) {
      return NextResponse.json({ ok: false, error: "invalid_kind" }, { status: 400 });
    }
    const row = await recordLaunchEvent({
      kind: kind as Parameters<typeof recordLaunchEvent>[0]["kind"],
      product: typeof body.product === "string" ? body.product : undefined,
      accountRef: typeof body.accountRef === "string" ? body.accountRef : null,
    });
    return NextResponse.json({ ok: true, id: row.id });
  }

  return NextResponse.json({ ok: false, error: "unknown_action" }, { status: 400 });
}
