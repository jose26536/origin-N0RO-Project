import { createHash } from "node:crypto";
import { behaviorProduct, productForPath, type BehaviorName } from "./behavior-events";

export function authProduct(next: string) {
  const path = new URL(next, "https://n0ro.com");
  return behaviorProduct(path.searchParams.get("product")) || productForPath(path.pathname) || undefined;
}
/** PKCE and product cookies are host-only. Keep auth on the same trusted public host. */
export function authOrigin(incoming: string, configured: string) {
  const fallback = new URL(configured).origin;
  const url = new URL(incoming);
  return url.origin === fallback || (url.protocol === "https:" && !url.port && ["n0ro.com", "www.n0ro.com"].includes(url.hostname)) ? url.origin : fallback;
}

/** Canonicalize before PKCE issuance; Fly's internal request URL may be HTTP. */
export function oauthInitiationRedirect(host: string | null, configured: string, next: string) {
  const origin = new URL(configured);
  if (host?.toLowerCase() === origin.host.toLowerCase()) return null;
  const target = new URL("/auth/google", origin);
  target.searchParams.set("next", next);
  return target;
}

export function oauthExchangeReason(code: unknown) {
  return code === "pkce_code_verifier_not_found" ? "OAUTH_PKCE_VERIFIER_MISSING"
    : code === "bad_code_verifier" ? "OAUTH_PKCE_VERIFIER_MISMATCH"
    : code === "flow_state_expired" ? "OAUTH_CODE_EXPIRED"
    : "OAUTH_EXCHANGE_FAILED";
}
export class OAuthExchangeError extends Error {
  constructor(readonly reason: ReturnType<typeof oauthExchangeReason>) { super(reason); }
}

export type EventSink = (event: BehaviorName, accountId?: string, metadata?: Record<string, unknown>) => Promise<void>;
export function accountEventId(event: string, accountId: string) {
  return createHash("sha256").update(JSON.stringify(["auth-observability-v1", event, accountId])).digest("hex");
}
export function safeFailure(status: number, code?: unknown) {
  return status === 429 ? "RATE_LIMITED" : status === 409 ? "ACCOUNT_EXISTS" : status === 401 ? "INVALID_CREDENTIALS" : status >= 500 ? "STORE_UNAVAILABLE" : code === "no_session" ? "INVALID_CREDENTIALS" : "INVALID_INPUT";
}
/** Receives server results, never request credentials or provider error bodies. */
export async function observedResponse<T extends Response>(
  kind: "signup" | "login" | "product", run: () => Promise<T>, emit: EventSink,
  productSuccess?: (body: Record<string, unknown>) => boolean,
): Promise<T> {
  const started = kind === "signup" ? "SIGNUP_STARTED" : kind === "login" ? "LOGIN_STARTED" : "PRODUCT_ACTION_STARTED";
  const failed = kind === "signup" ? "SIGNUP_FAILED" : kind === "login" ? "LOGIN_FAILED" : "PRODUCT_ACTION_FAILED";
  await emit(started);
  try {
    const response = await run();
    const body = await response.clone().json().catch(() => ({})) as Record<string, unknown>;
    const account = body.account as { id?: unknown } | undefined;
    const accountId = typeof account?.id === "string" && /^acct_[a-zA-Z0-9_-]+$/.test(account.id) ? account.id : undefined;
    const availability = (body.data as { availability?: { STATUS?: string } } | undefined)?.availability;
    const success = response.ok && body.ok === true && (kind !== "product" || availability?.STATUS !== "BLOCKED") && (kind === "product" ? (!productSuccess || productSuccess(body)) : Boolean(accountId));
    if (!success) await emit(failed, undefined, { reason: kind === "product" ? response.status >= 500 ? "PRODUCT_UNAVAILABLE" : "PRODUCT_REJECTED" : safeFailure(response.status, body.code) });
    else if (kind === "product") await emit("PRODUCT_ACTION_SUCCEEDED");
    else {
      if (kind === "signup") {
        await emit("PRODUCT_ACCOUNT_CREATED", accountId, { eventId: accountEventId("PRODUCT_ACCOUNT_CREATED", accountId!) });
        await emit("SIGNUP_SUCCEEDED", accountId, { eventId: accountEventId("SIGNUP_SUCCEEDED", accountId!) });
      } else { await emit("PRODUCT_ACCOUNT_LINKED", accountId); await emit("LOGIN_SUCCEEDED", accountId); }
      await emit("SESSION_CREATED", accountId);
    }
    return response;
  } catch (error) {
    await emit(failed, undefined, { reason: kind === "product" ? "PRODUCT_UNAVAILABLE" : "UNKNOWN_AUTH_FAILURE" });
    throw error;
  }
}

export type OAuthDependencies = {
  code: string | null; providerError: boolean;
  exchange: (code: string) => Promise<void>;
  account: (onCreate: () => Promise<void>) => Promise<{ accountId: string; created: boolean }>;
  session: (accountId: string) => Promise<void>;
  emit: EventSink;
};
/** Stages are explicit so errors never require persisting the provider's payload. */
export async function observedOAuth(deps: OAuthDependencies) {
  let reason = deps.providerError ? "OAUTH_PROVIDER_ERROR" : "OAUTH_CODE_MISSING";
  let created = false;
  try {
    if (deps.providerError || !deps.code) throw new Error("auth_rejected");
    reason = "OAUTH_EXCHANGE_FAILED";
    await deps.exchange(deps.code);
    reason = "ACCOUNT_LINK_FAILED";
    const account = await deps.account(async () => {
      reason = "ACCOUNT_CREATE_FAILED";
      await deps.emit("SIGNUP_STARTED");
    });
    created = account.created;
    if (account.created) {
      await deps.emit("PRODUCT_ACCOUNT_CREATED", account.accountId, { eventId: accountEventId("PRODUCT_ACCOUNT_CREATED", account.accountId) });
    } else await deps.emit("PRODUCT_ACCOUNT_LINKED", account.accountId);
    reason = "SESSION_CREATE_FAILED";
    await deps.session(account.accountId);
    await deps.emit("SESSION_CREATED", account.accountId);
    if (account.created) await deps.emit("SIGNUP_SUCCEEDED", account.accountId, { eventId: accountEventId("SIGNUP_SUCCEEDED", account.accountId) });
    await deps.emit("LOGIN_SUCCEEDED", account.accountId);
    await deps.emit("GOOGLE_OAUTH_CALLBACK_SUCCEEDED", account.accountId);
    return account.accountId;
  } catch (error) {
    if (reason === "OAUTH_EXCHANGE_FAILED" && error instanceof OAuthExchangeError) reason = error.reason;
    await deps.emit("GOOGLE_OAUTH_CALLBACK_FAILED", undefined, { reason });
    await deps.emit("LOGIN_FAILED", undefined, { reason });
    if (reason === "ACCOUNT_CREATE_FAILED" || (created && reason === "SESSION_CREATE_FAILED")) await deps.emit("SIGNUP_FAILED", undefined, { reason });
    return null;
  }
}
