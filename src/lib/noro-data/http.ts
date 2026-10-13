import { randomBytes } from "node:crypto";
import { getRuntime } from "./runtime";
import { withNoroCoreResponse } from "./response";

export const NORO_DATA_MAX_BODY_BYTES = 32_768;

/** Accept middleware `x-request-id` (UUID) or prior `req_*` ids; otherwise mint `req_*`. */
export function resolveRequestId(incoming?: string | null): string {
  const raw = (incoming ?? "").trim();
  if (raw.length > 0 && raw.length <= 128 && /^[A-Za-z0-9_-]+$/.test(raw)) {
    return raw;
  }
  return `req_${randomBytes(8).toString("hex")}`;
}

export type V1HttpResult = {
  status: number;
  body: Record<string, unknown>;
};

export function parseBearer(authorization: string | null | undefined): string {
  const auth = authorization ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return "";
}

export function parseJsonObject(
  raw: string,
): { ok: true; value: Record<string, unknown> } | { ok: false; status: number; body: Record<string, unknown> } {
  if (raw.length > NORO_DATA_MAX_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      body: {
        ok: false,
        requestId: "rejected",
        code: "payload_too_large",
        message: `JSON body must be ≤ ${NORO_DATA_MAX_BODY_BYTES} bytes.`,
        fabricated: false,
      },
    };
  }
  if (!raw.trim()) return { ok: true, value: {} };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 400,
        body: {
          ok: false,
          requestId: "rejected",
          code: "invalid_json",
          message: "Body must be a JSON object.",
          fabricated: false,
        },
      };
    }
    return { ok: true, value: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      status: 400,
      body: {
        ok: false,
        requestId: "rejected",
        code: "invalid_json",
        message: "Malformed JSON body.",
        fabricated: false,
      },
    };
  }
}

export async function handleV1Post(opts: Parameters<typeof handleLegacyV1Post>[0]): Promise<V1HttpResult> {
  const result = await handleLegacyV1Post(opts);
  return { ...result, body: withNoroCoreResponse(result.body) };
}

async function handleLegacyV1Post(opts: {
  authorization?: string | null;
  category: string;
  action: string;
  rawBody: string;
  contentLength?: number;
  idempotencyKey?: string;
  clientRequestId?: string | null;
}): Promise<V1HttpResult> {
  if (
    typeof opts.contentLength === "number" &&
    Number.isFinite(opts.contentLength) &&
    opts.contentLength > NORO_DATA_MAX_BODY_BYTES
  ) {
    return {
      status: 413,
      body: {
        ok: false,
        requestId: "rejected",
        code: "payload_too_large",
        message: `JSON body must be ≤ ${NORO_DATA_MAX_BODY_BYTES} bytes.`,
        fabricated: false,
      },
    };
  }
  const parsed = parseJsonObject(opts.rawBody);
  if (!parsed.ok) return { status: parsed.status, body: parsed.body };

  if (!process.env.NODE_TEST_CONTEXT) {
    const { ensureOwnedCorpusReady } = await import("./owned-network/persist");
    await ensureOwnedCorpusReady();
  }

  const result = await getRuntime().gateway.handle({
    apiKey: parseBearer(opts.authorization),
    category: opts.category,
    action: opts.action,
    input: parsed.value,
    idempotencyKey: opts.idempotencyKey,
    clientRequestId: opts.clientRequestId,
  });
  const status = result.ok
    ? 200
    : result.code === "unauthorized"
      ? 401
      : result.code === "rate_limited"
        ? 429
        : result.code === "insufficient_credits" || result.code === "negative_margin_block"
          ? 402
          : result.code === "kill_switch"
            ? 423
            : 400;
  if (!result.ok) {
    return {
      status,
      body: {
        ...result,
        request_id: result.requestId,
        payment_required: result.payment_required === true,
        PAYMENT_REQUIRED: result.payment_required === true || result.code === "insufficient_credits",
      },
    };
  }
  return {
    status,
    body: {
      ...result,
      request_id: result.requestId,
      source: result.meta.source ?? result.meta.provider,
      origin: result.meta.origin,
      freshness: result.meta.freshness,
      provenance: result.fieldProvenance,
      credits_used: result.meta.credits_used ?? result.meta.creditsCharged,
      credits_remaining: result.meta.credits_remaining ?? result.meta.creditBalance,
      pagination: result.meta.pagination ?? null,
    },
  };
}
