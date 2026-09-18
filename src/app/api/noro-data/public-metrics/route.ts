import { NextResponse } from "next/server";
import { loadPublicCorpusMetrics } from "@/lib/noro-data/public-metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const metrics = await loadPublicCorpusMetrics();
    return NextResponse.json(
      { ok: true, metrics },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "metrics_unavailable" }, { status: 503 });
  }
}
