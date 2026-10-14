import { observedResponse } from "./observability-flow";
import { observeBehavior } from "./behavior-request";
import { NextRequest, NextResponse } from "next/server";
import { handleV1Post, NORO_DATA_MAX_BODY_BYTES } from "./http";
import { withNoroCoreResponse } from "./response";

async function serveUnifiedV1(
  request: NextRequest,
  category: string,
  action: string,
): Promise<NextResponse> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > NORO_DATA_MAX_BODY_BYTES && request.method !== "GET") {
    return NextResponse.json(
      withNoroCoreResponse({
        ok: false,
        requestId: "rejected",
        request_id: "rejected",
        code: "payload_too_large",
        message: `JSON body must be ≤ ${NORO_DATA_MAX_BODY_BYTES} bytes.`,
        fabricated: false,
      }),
      { status: 413 },
    );
  }

  let raw = "{}";
  if (request.method === "GET") {
    const input: Record<string, unknown> = {};
    request.nextUrl.searchParams.forEach((value, key) => {
      input[key] = value;
    });
    raw = JSON.stringify(input);
  } else {
    raw = await request.text();
  }

  const result = await handleV1Post({
    authorization: request.headers.get("authorization"),
    category,
    action,
    rawBody: raw,
    contentLength: request.method === "GET" ? undefined : Number.isFinite(declared) ? declared : undefined,
    idempotencyKey: request.headers.get("idempotency-key") ?? undefined,
    clientRequestId: request.headers.get("x-request-id"),
  });
  if (category === "leads" && result.status < 400 && result.body.ok !== false) {
    await observeBehavior(request, "leads_run", "leads");
  }
  const rid = String(result.body.requestId ?? result.body.request_id ?? "");
  return NextResponse.json(result.body, {
    status: result.status,
    headers: rid ? { "x-request-id": rid } : undefined,
  });
}

export async function handleUnifiedV1(request: NextRequest, category: string, action: string): Promise<NextResponse> {
  const product = category === "leads" ? "leads" : "api";
  return observedResponse("product", () => serveUnifiedV1(request, category, action),
    (event, id, metadata) => observeBehavior(request, event, product, undefined, id, metadata));
}
