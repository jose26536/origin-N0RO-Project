import { NextResponse } from "next/server";
import { v1Endpoints } from "@/lib/noro-data/catalog";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    ok: true,
    product: "noro-data",
    mode: "free-beta",
    endpoints: v1Endpoints().map((c) => ({
      id: c.id,
      path: `/api/v1/noro-data/${c.category}/${c.action}`,
      credits: c.credits,
    })),
    auth: "Authorization: Bearer noro_…",
  });
}
