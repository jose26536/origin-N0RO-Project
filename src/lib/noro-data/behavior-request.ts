import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { behaviorIdentity, appendBehavior, attribution, sourceAttribution, makeBehaviorEvent, readBehavior, behaviorProduct, type BehaviorName, type BehaviorEvent } from "./behavior-events";
import { parseDataSession, issueDataSession, SESSION_COOKIE } from "./account-auth";
import { getStore } from "./store";
import { isRealLaunchAccount } from "./launch-traffic";

export function behaviorRequestExcluded(request: NextRequest) {
  return Boolean(process.env.NODE_TEST_CONTEXT || request.headers.get("x-noro-proof") === "1" || request.headers.has("x-noro-operator-key") || request.cookies.has("noro_op") || request.cookies.get("noro_internal")?.value === "1");
}
export async function recordBehaviorRequest(request: NextRequest, inputs: Record<string, unknown>[], trustedAccountId?: string) {
  if (behaviorRequestExcluded(request)) return;
  const jar = await cookies();
  let accountId = trustedAccountId || parseDataSession(jar.get(SESSION_COOKIE)?.value);
  if (!trustedAccountId && request.headers.get("authorization")) {
    const { parseBearer } = await import("./http");
    const key = await getStore().findKey(parseBearer(request.headers.get("authorization")));
    accountId = key && !key.revokedAt ? key.accountId : null;
  }
  const apiWithoutBrowser = Boolean(request.headers.get("authorization") && !jar.has("noro_behavior_session"));
  const account = accountId ? await getStore().getAccount(accountId) : null;
  if (account && !isRealLaunchAccount(account)) return;
  const previousAccountId = parseDataSession(request.cookies.get(SESSION_COOKIE)?.value);
  const boundAccountId = parseDataSession(jar.get("noro_behavior_binding")?.value) || previousAccountId;
  const { visitorId, sessionId } = behaviorIdentity(jar.get("noro_behavior_visitor")?.value, jar.get("noro_behavior_session")?.value, boundAccountId, account?.id ?? null);
  const opts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", ...(["n0ro.com", "www.n0ro.com"].includes((request.headers.get("host") || request.nextUrl.hostname).split(":")[0]) ? { domain: "n0ro.com" } : {}) };
  if (!apiWithoutBrowser && account) jar.set("noro_behavior_binding", issueDataSession(account.id), { ...opts, maxAge: 1800 });
  else if (!apiWithoutBrowser && boundAccountId) jar.delete("noro_behavior_binding");
  if (!apiWithoutBrowser) jar.set("noro_behavior_visitor", visitorId, { ...opts, maxAge: 2592000 });
  if (!apiWithoutBrowser) jar.set("noro_behavior_session", sessionId, { ...opts, maxAge: 1800 });
  let source: Record<string, unknown> = {};
  try { source = boundAccountId && boundAccountId !== account?.id ? {} : sourceAttribution(JSON.parse(jar.get("noro_behavior_source")?.value || "{}")); } catch { /* ignore invalid cookie */ }
  const incoming = inputs.map(sourceAttribution).find(a => Object.keys(a).length);
  if (incoming && !Object.keys(source).length) source = incoming;
  if (Object.keys(source).length) jar.set("noro_behavior_source", JSON.stringify(source), { ...opts, maxAge: 1800 });
  const events = inputs.map(input => makeBehaviorEvent({ ...input, ...source }, { visitorId: apiWithoutBrowser ? null : visitorId, sessionId: apiWithoutBrowser ? null : sessionId, accountId: account?.id ?? null })).filter(e => e !== null);
  const openings = events.filter(e => e.event === "product_open").map(e => ({ ...e, event: "PRODUCT_OPENED" as const }));
  await appendBehavior([...events, ...openings]);
}
// Telemetry errors must never block auth, product usage or billing.
export async function observeBehavior(request: NextRequest, event: BehaviorName, product?: string, action?: string, accountId?: string, metadata: Record<string, unknown> = {}) {
  try { const pathname = request.nextUrl?.pathname || new URL(request.url).pathname; await recordBehaviorRequest(request, [{ event, path: pathname, product, metadata: { ...metadata, action } }], accountId); }
  catch { console.warn("noro_behavior_write_failed"); }
}

/** Called only after existing Stripe verifier/reconciler accepts a completed session. */
export async function observeCheckoutCompletion(raw: string, result: Record<string, unknown>) {
  if (process.env.NODE_TEST_CONTEXT || !result.ok || result.ignored || result.duplicate || !["trial_verified", "granted"].includes(String(result.outcome))) return;
  try {
    const envelope = JSON.parse(raw);
    if (envelope.type !== "checkout.session.completed" || envelope.livemode !== true) return;
    const session = envelope.data?.object;
    await observeConfirmedSession(String(session?.id || ""), String(session?.metadata?.noro_account_id || ""));
  } catch { console.warn("noro_behavior_write_failed"); }
}
export async function observeConfirmedSession(sessionId: string, accountId: string, request?: NextRequest) {
  if (process.env.NODE_TEST_CONTEXT || (request && behaviorRequestExcluded(request))) return;
  try {
    const { launchContracts } = await import("./billing-repository");
    const contract = (await launchContracts(accountId)).find(c => c.sessionId === sessionId && (c.trialStartedAt || c.settled.length));
    if (!contract || !behaviorProduct(contract.product)) return;
    const account = await getStore().getAccount(accountId);
    if (!account || !isRealLaunchAccount(account)) return;
    const end = new Date(), start = new Date(+end - 86400000);
    const history = await readBehavior(start, end);
    const opening = history.filter(e => e.event === "checkout_start" && e.accountId === accountId && e.product === contract.product).at(-1);
    const event: BehaviorEvent = { timestamp: end.toISOString(), visitorId: opening?.visitorId ?? null, sessionId: opening?.sessionId ?? null, accountId, event: "checkout_complete", path: "/data/billing", product: contract.product, ...(opening ? attribution(opening) : {}), metadata: { action: "trial" } };
    await appendBehavior([event]);
  } catch { console.warn("noro_behavior_write_failed"); }
}
