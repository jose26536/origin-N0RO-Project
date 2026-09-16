import { NextRequest, NextResponse } from "next/server";
import { handleV1Post, NORO_DATA_MAX_BODY_BYTES } from "@/lib/noro-data/http";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ category: string; action: string }> },
) {
  const { category, action } = await context.params;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > NORO_DATA_MAX_BODY_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        requestId: "rejected",
        code: "payload_too_large",
        message: `JSON body must be ≤ ${NORO_DATA_MAX_BODY_BYTES} bytes.`,
        fabricated: false,
      },
      { status: 413 },
    );
  }
  const raw = await request.text();
  const result = await handleV1Post({
    authorization: request.headers.get("authorization"),
    category,
    action,
    rawBody: raw,
    contentLength: Number.isFinite(declared) ? declared : undefined,
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ category: string; action: string }> },
) {
  const { category, action } = await context.params;
  if (category !== "content" && category !== "entity" && category !== "youtube" && category !== "market") {
    return NextResponse.json(
      {
        ok: false,
        code: "method_not_allowed",
        message: "Use POST. Search/profile also accept GET. Health: GET /api/v1/noro-data/health",
        fabricated: false,
      },
      { status: 405 },
    );
  }
  const input: Record<string, unknown> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    input[key] = value;
  });
  const result = await handleV1Post({
    authorization: request.headers.get("authorization"),
    category,
    action,
    rawBody: JSON.stringify(input),
  });
  return NextResponse.json(result.body, { status: result.status });
}
