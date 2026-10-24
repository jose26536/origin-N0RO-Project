import type { NextRequest } from "next/server";
import { NORO_DATA_MAX_BODY_BYTES, resolveRequestId } from "../http";
import { withNoroCoreResponse } from "../response";
import type { NoroDataStore } from "../store";
import { testDeliveryConfig, type TestDeliveryService } from "./test-delivery";

/** Session-only: the single delivery test is an operator action, never available to API keys or other accounts. */
export async function handleTestDelivery(service: TestDeliveryService, store: NoroDataStore, opts: { accountId: string | null; requestId?: string | null; method: string; input: Record<string, unknown> }) {
  const requestId = resolveRequestId(opts.requestId);
  const respond = (status: number, body: Record<string, unknown>) => ({ status, body: withNoroCoreResponse({ requestId, capability: "leads.outreach.test_delivery", provider: "noro-outreach", ...body }) });
  const account = opts.accountId ? await store.getAccount(opts.accountId) : undefined;
  if (!account) return respond(401, { ok: false, code: "unauthorized" });
  const operator = testDeliveryConfig(service.deps.env).operator;
  if (!operator || account.email.toLowerCase() !== operator) return respond(403, { ok: false, code: "test_delivery_operator_only" });
  if (account.killSwitch || await store.isKilled("global") || await store.isKilled("outreach")) return respond(423, { ok: false, code: "outreach_paused" });
  if (await store.hitRateLimit(`outreach-test-delivery:${account.id}`, 20)) return respond(429, { ok: false, code: "rate_limited" });
  const input = opts.input, id = String(input.id ?? "");
  try {
    let data: unknown;
    if (opts.method === "GET") data = input.action === "sender" ? await service.checkSender() : await service.status(account.id);
    else if (opts.method === "POST") {
      switch (input.action) {
        case "prepare": data = await service.prepare(account.id); break;
        case "approve": data = await service.approve(account.id, id, String(input.digest ?? ""), input.confirm === true); break;
        case "send": data = await service.send(account.id, id, input.execute === true); break;
        case "refresh": data = await service.refreshDelivery(account.id, id); break;
        case "confirm_receipt": data = await service.confirmReceipt(account.id, id, input.confirm === true); break;
        default: return respond(400, { ok: false, code: "invalid_action" });
      }
    } else return respond(405, { ok: false, code: "method_not_allowed" });
    const refused = (data as { refused?: string | null })?.refused;
    return respond(refused ? 409 : 200, { ok: !refused, data, errors: refused ? [{ code: refused }] : [] });
  } catch (e) {
    const code = e instanceof Error ? e.message : "test_delivery_failed";
    return respond(code === "outreach_busy" ? 409 : code.endsWith("not_found") ? 404 : 400, { ok: false, code });
  }
}

/** CSRF check against the Host the browser addressed; the scheme may differ behind a TLS-terminating proxy. */
export function sameHostOrigin(origin: string | null, host: string | null) {
  if (!origin || !host) return false;
  try { return new URL(origin).host.toLowerCase() === host.toLowerCase(); } catch { return false; }
}

export async function serveTestDelivery(request: NextRequest, method: string) {
  const { getTestDeliveryService } = await import("./test-delivery"), { readAccountId } = await import("../console-session"), { getStore } = await import("../store");
  const requestId = request.headers.get("x-request-id"), fail = (status: number, code: string) => Response.json(withNoroCoreResponse({ ok: false, requestId: resolveRequestId(requestId), code }), { status });
  if (request.headers.get("authorization")) return fail(403, "session_required");
  if (method === "POST" && !sameHostOrigin(request.headers.get("origin"), request.headers.get("host"))) return fail(403, "forbidden_origin");
  let input: Record<string, unknown> = {};
  if (method === "GET") request.nextUrl.searchParams.forEach((v, k) => { input[k] = v; });
  else {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > NORO_DATA_MAX_BODY_BYTES) return fail(413, "payload_too_large");
    try { input = JSON.parse(raw); if (!input || Array.isArray(input) || typeof input !== "object") throw Error(); } catch { return fail(400, "invalid_json"); }
  }
  const result = await handleTestDelivery(getTestDeliveryService(), getStore(), { accountId: await readAccountId(), requestId, method, input });
  return Response.json(result.body, { status: result.status, headers: { "x-request-id": String(result.body.requestId), "cache-control": "no-store" } });
}
