import { NextRequest, NextResponse } from "next/server";
import { getRuntime } from "@/lib/noro-data/runtime";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ category: string; action: string }> },
) {
  const { category, action } = await context.params;
  const auth = request.headers.get("authorization") ?? "";
  const apiKey = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : "";
  let input: Record<string, unknown> = {};
  try {
    input = (await request.json()) as Record<string, unknown>;
  } catch {
    input = {};
  }
  const result = await getRuntime().gateway.handle({
    apiKey,
    category,
    action,
    input,
  });
  const status = result.ok
    ? 200
    : result.code === "unauthorized"
      ? 401
      : result.code === "rate_limited"
        ? 429
        : result.code === "insufficient_credits"
          ? 402
          : result.code === "kill_switch"
            ? 423
            : 400;
  return NextResponse.json(result, { status });
}
