import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Fly / load-balancer health. Body is { ok: true } only — no row counts.
 */
export async function GET() {
  try {
    await prisma.$queryRawUnsafe('SELECT "verifyPaid", "verifyChecksRemaining", "verifyPeriodEnd" FROM "NoroDataAccount" LIMIT 0');
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
