import { observedResponse, accountEventId } from "@/lib/noro-data/observability-flow";
import { verifiedSupabaseAccount } from "@/lib/noro-data/oauth-account";
import { postAuthenticationPath } from "@/lib/noro-data/trial-onboarding";
import { activeLaunchContract } from "@/lib/noro-data/billing-repository";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";
import { LAUNCH_OFFERS } from "@/lib/noro-data/launch-offers";
import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getStore } from "@/lib/noro-data/store";
import { CAPABILITIES } from "@/lib/noro-data/catalog";
import { consoleSnapshot, readAccountId, SESSION_COOKIE } from "@/lib/noro-data/console-session";
import { getRuntime } from "@/lib/noro-data/runtime";
import {
  hashPassword,
  issueDataSession,
  passwordsMatch,
  sessionCookieOptions,
  validatePassword,
} from "@/lib/noro-data/account-auth";
import {
  isIntelligencePlanId,
  isNoroProductId,
  quoteLeadResult,
} from "@/lib/noro-data/products";

export const runtime = "nodejs";

function jsonError(error: string, status = 400, code?: string) {
  return NextResponse.json({ ok: false, error, code }, { status });
}

async function setSession(accountId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, issueDataSession(accountId), sessionCookieOptions());
}

function jsonSession(accountId: string, body: Record<string, unknown>) {
  const res = NextResponse.json({ ok: true, ...body });
  res.cookies.set(SESSION_COOKIE, issueDataSession(accountId), sessionCookieOptions());
  return res;
}

async function authenticatedResponse(accountId: string, input: Record<string, unknown>) {
  const fallback = isNoroProductId(input.product) ? LAUNCH_OFFERS[input.product].href : "/dashboard";
  const next = customerReturnPath(typeof input.returnTo === "string" ? input.returnTo : null, fallback);
  let redirectTo = "/data/billing";
  try { redirectTo = await postAuthenticationPath(accountId, next, activeLaunchContract); } catch { /* Auth remains established; billing can retry. */ }
  return jsonSession(accountId, { ...(await consoleSnapshot(accountId)), redirectTo });
}

export async function GET(request: NextRequest) {
  let id = await readAccountId();
  if (id && !await getStore().getAccount(id)) id = null;
  // Repair only the current server-verified identity, never bulk historical users.
  if (!id && request.cookies.getAll().some(c => /^sb-.*-auth-token/.test(c.name))) {
    let reason = "ACCOUNT_LINK_FAILED";
    try {
      const { createClient } = await import("@/lib/supabase/server");
      const { data, error } = await (await createClient()).auth.getUser();
      if (!error && data.user) {
        const result = await verifiedSupabaseAccount(getStore(), data.user, async () => { reason = "ACCOUNT_CREATE_FAILED"; await observeBehavior(request, "SIGNUP_STARTED"); });
        id = result.account.id;
        await observeBehavior(request, result.created ? "PRODUCT_ACCOUNT_CREATED" : "PRODUCT_ACCOUNT_LINKED", undefined, undefined, id, result.created ? { eventId: accountEventId("PRODUCT_ACCOUNT_CREATED", id) } : {});
        reason = "SESSION_CREATE_FAILED";
        await setSession(id);
        await observeBehavior(request, "SESSION_CREATED", undefined, undefined, id);
        if (result.created) await observeBehavior(request, "SIGNUP_SUCCEEDED", undefined, undefined, id, { eventId: accountEventId("SIGNUP_SUCCEEDED", id) });
        await observeBehavior(request, "LOGIN_SUCCEEDED", undefined, undefined, id);
      } else await observeBehavior(request, "LOGIN_FAILED", undefined, undefined, undefined, { reason: "UNKNOWN_AUTH_FAILURE" });
    } catch {
      await observeBehavior(request, "LOGIN_FAILED", undefined, undefined, undefined, { reason });
      if (reason === "ACCOUNT_CREATE_FAILED") await observeBehavior(request, "SIGNUP_FAILED", undefined, undefined, undefined, { reason });
      id = null;
    }
  }
  if (!id) return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  const snap = await consoleSnapshot(id);
  if (!snap) return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  return NextResponse.json({ ok: true, ...snap });
}

export async function POST(request: NextRequest) {
  try {
    const input = await request.clone().json().catch(() => ({})) as Record<string, unknown>;
    const action = String(input.action || "");
    const product = ["verify", "api", "intelligence", "leads"].includes(String(input.product)) ? String(input.product) : action === "playground" ? "api" : action === "intel" && ["leads", "leads/icps", "leads/discover"].includes(String(input.resource)) ? "leads" : action === "ask" || action === "intel" ? "intelligence" : undefined;
    if (action === "signin") await observeBehavior(request, "sign_in_attempt", product, "signin");
    if (action === "gtm_send" || action === "gtm_schedule") await observeBehavior(request, "cold_email_attempt", "leads", action);
    const kind = action === "signup" ? "signup" : action === "signin" ? "login" : ["ask", "intel", "playground"].includes(action) ? "product" : null;
    const response = kind ? await observedResponse(kind, () => postConsole(request),
      (event, id, metadata) => observeBehavior(request, event, product, action, id, metadata),
      data => action !== "playground" || (Number((data.result as { status?: number })?.status) < 400 && ((data.result as { body?: { ok?: boolean } })?.body?.ok !== false)),
    ) : await postConsole(request);
    if (response.ok && input.resource !== "leads/icps" && (action === "ask" || action === "intel" || action === "playground")) {
      const data = await response.clone().json().catch(() => ({}));
      if (data.ok && (action !== "playground" || (data.result?.status < 400 && data.result?.body?.ok !== false))) {
        if (product === "leads" || product === "intelligence") await observeBehavior(request, product === "leads" ? "leads_run" : "intelligence_run", product, action);
        await observeBehavior(request, "activation", product, action);
      }
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/Can't reach database|session_secret_missing|P1001|P1017/i.test(message)) {
      return jsonError(
        "NORO cannot reach the account store right now. Try again shortly.",
        503,
        "store_unavailable",
      );
    }
    return jsonError("Request failed", 500, "internal");
  }
}

async function postConsole(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const store = getStore();

  if (action === "signup") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email.includes("@")) return jsonError("Valid email required");
    const passwordError = validatePassword(password);
    if (passwordError) return jsonError(passwordError);
    const existing = await store.findAccountByEmail(email);
    if (existing) return jsonError("An account with that email already exists. Sign in.", 409, "exists");
    const passwordHash = await hashPassword(password);
    let account;
    try {
      account = await store.createAccount(email, { external: request.headers.get("x-noro-proof") !== "1", passwordHash, rejectExisting: true });
    } catch (error) {
      if (error instanceof Error && error.message === "account_exists") return jsonError("An account with that email already exists. Sign in.", 409, "exists");
      throw error;
    }
    await observeBehavior(request, "PRODUCT_ACCOUNT_CREATED", String(body.product || ""), "signup", account.id, { eventId: accountEventId("PRODUCT_ACCOUNT_CREATED", account.id) });
    if (body.product === "api") await store.recordUsage({ accountId: account.id, keyId: "launch", endpoint: "API_SIGNUPS", provider: "noro", credits: 0, cogsUsd: 0, latencyMs: 0, cacheHit: true, status: "ok" });
    const keys = await store.listKeys(account.id);
    if (!keys.some((k) => !k.revokedAt)) {
      await store.issueKey(account.id, "default", ["*"]);
    }
    await setSession(account.id);
    if (isNoroProductId(body.product)) {
      await store.setPreferredProduct(account.id, body.product);
    }
    return authenticatedResponse(account.id, body);
  }

  if (action === "signin") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email.includes("@") || !password) {
      return jsonError("Invalid email or password", 401, "unauthorized");
    }
    if (await store.hitRateLimit(`login:${email}`, 10)) {
      return jsonError("Too many sign-in attempts. Try again in a minute.", 429, "rate_limited");
    }
    const account = await store.findAccountByEmail(email);
    const hash = account ? await store.getPasswordHash(account.id) : null;
    if (!account || !hash || !(await passwordsMatch(password, hash))) {
      return jsonError("Invalid email or password", 401, "unauthorized");
    }
    const keys = await store.listKeys(account.id);
    if (!keys.some((k) => !k.revokedAt)) {
      await store.issueKey(account.id, "default", ["*"]);
    }
    await setSession(account.id);
    return authenticatedResponse(account.id, body);
  }

  const accountId = await readAccountId();
  if (!accountId || !(await store.getAccount(accountId))) {
    return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  }

  if (!process.env.NODE_TEST_CONTEXT) {
    const { ensureOwnedCorpusReady } = await import("@/lib/noro-data/owned-network/persist");
    await ensureOwnedCorpusReady();
  }

  if (action === "set_password") {
    const password = String(body.password ?? "");
    const passwordError = validatePassword(password);
    if (passwordError) return jsonError(passwordError);
    await store.setPasswordHash(accountId, await hashPassword(password));
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "issue_key") {
    const name = String(body.name ?? "key").slice(0, 40);
    const scopes = Array.isArray(body.scopes)
      ? (body.scopes as unknown[]).map(String)
      : ["*"];
    await store.issueKey(accountId, name, scopes);
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "revoke_key") {
    await store.revokeKey(accountId, String(body.keyId ?? ""));
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "rotate_key") {
    await store.rotateKey(accountId, String(body.keyId ?? ""));
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "support") {
    const subject = String(body.subject ?? "").slice(0, 120);
    const text = String(body.body ?? "").slice(0, 4000);
    if (!subject || !text) {
      return jsonError("Subject and message required");
    }
    await store.openTicket(accountId, subject, text);
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "playground") {
    const category = String(body.category ?? "");
    const endpointAction = String(body.endpointAction ?? "");
    const input = (body.input as Record<string, unknown>) ?? {};
    const key = await store.findActiveKey(accountId);
    if (!key) return jsonError("Issue an API key first");
    const spec = CAPABILITIES.find(
      (c) => c.category === category && c.action === endpointAction,
    );
    if (!spec) return jsonError("Unknown endpoint");
    const result = await getRuntime().gateway.handle({
      sessionAccountId: accountId,
      category,
      action: endpointAction,
      input,
    });
    return NextResponse.json({ ok: true, result, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "intel") {
    const { handleIntelligence } = await import("@/lib/noro-data/intelligence-http");
    const resource = String(body.resource ?? "trends");
    const result = await handleIntelligence({
      store,
      sessionAccountId: accountId,
      method: String(body.method ?? "GET"),
      resource,
      id: body.id ? String(body.id) : undefined,
      input: (body.input as Record<string, unknown>) ?? {},
    });
    return NextResponse.json({ ok: result.status < 400, result: result.body, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "set_product") {
    const product = body.product === null ? null : String(body.product ?? "");
    if (product !== null && !isNoroProductId(product)) return jsonError("Unknown product");
    await store.setPreferredProduct(accountId, product);
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "save_list") {
    const name = String(body.name ?? "Untitled list").slice(0, 80);
    const product = isNoroProductId(body.product) ? body.product : "leads";
    await store.createSavedList(accountId, name, product);
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "save_list_item") {
    const listId = String(body.listId ?? "");
    const kind = body.kind === "person" || body.kind === "lead" ? body.kind : "company";
    const entityId = String(body.entityId ?? "").slice(0, 200);
    const payload =
      body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
        ? (body.payload as Record<string, unknown>)
        : {};
    if (!listId || !entityId) return jsonError("listId and entityId required");
    const list = await store.addSavedListItem(accountId, listId, { kind, entityId, payload });
    if (!list) return jsonError("List not found", 404);
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "enrich_preview") {
    const kind =
      body.kind === "contact_enrichment" || body.kind === "full_lead" || body.kind === "person_discovery"
        ? body.kind
        : "company_profile";
    const providerCostUsd = Number(body.providerCostUsd ?? (kind === "contact_enrichment" ? 0.04 : 0.01));
    const quote = quoteLeadResult(kind, Number.isFinite(providerCostUsd) ? providerCostUsd : 0.01);
    const account = await store.getAccount(accountId);
    return NextResponse.json({
      ok: true,
      preview: {
        kind,
        credits: quote.credits,
        customerPriceUsd: quote.customerPriceUsd,
        providerCostUsd: quote.providerCostUsd,
        grossMarginPercent: quote.grossMarginPercent,
        sufficient: (account?.creditBalance ?? 0) >= quote.credits,
        note: "Estimate only. Confirm to reserve, enrich, then settle actual usage. No provider call yet.",
      },
      ...(await consoleSnapshot(accountId)),
    });
  }

  if (action === "set_intelligence_plan") {
    const planId = String(body.planId ?? "trial");
    if (!isIntelligencePlanId(planId)) return jsonError("Unknown plan");
    if (planId === "enterprise") return jsonError("Enterprise is a negotiated contract", 400, "enterprise_not_self_serve");
    if (planId !== "trial") {
      return jsonError("Paid plans require Stripe TEST checkout", 400, "use_checkout");
    }
    await store.setIntelligencePlan(accountId, "trial");
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "corpus_overview") {
    const { loadPublicCorpusMetrics } = await import("@/lib/noro-data/public-metrics");
    const { getOwnedCorpus } = await import("@/lib/noro-data/owned-network/corpus");
    const metrics = await loadPublicCorpusMetrics();
    const corpus = getOwnedCorpus();
    const changes = corpus.knowledge.changes
      .slice(-24)
      .reverse()
      .map((change) => {
        const company = corpus.getCompany(change.entityId);
        return {
          id: change.id,
          entityId: change.entityId,
          name: company?.name ?? change.entityId,
          kind: change.kind,
          metric: change.metric,
          observedAt: change.observedAt,
        };
      });
    const signals = corpus.knowledge.signals.slice(0, 24).map((signal) => {
      const company = corpus.getCompany(signal.entityId);
      return {
        id: signal.id,
        entityId: signal.entityId,
        name: company?.name ?? signal.entityId,
        method: signal.method,
        freshnessScore: signal.signals.freshnessScore,
        confidenceScore: signal.signals.confidenceScore,
        sourceCoverage: signal.signals.sourceCoverage,
        observationCount: signal.signals.observationCount,
      };
    });
    return NextResponse.json({
      ok: true,
      result: { metrics, changes, signals },
      ...(await consoleSnapshot(accountId)),
    });
  }

  if (action === "company_detail") {
    const id = String(body.entityId ?? body.id ?? "").trim();
    if (!id) return jsonError("entityId is required");
    const { getOwnedCorpus } = await import("@/lib/noro-data/owned-network/corpus");
    const corpus = getOwnedCorpus();
    const company = corpus.getCompany(id);
    if (!company) return jsonError("Company not found", 404);
    const changes = corpus.knowledge.changes
      .filter((change) => change.entityId === id)
      .slice(-40)
      .reverse()
      .map((change) => ({
        id: change.id,
        at: change.observedAt,
        title: `${change.kind}${change.metric ? ` · ${change.metric}` : ""}`,
        detail:
          change.fromValue != null || change.toValue != null
            ? `${change.fromValue ?? "—"} → ${change.toValue ?? "—"}`
            : undefined,
      }));
    const signal = corpus.knowledge.signals.find((row) => row.entityId === id);
    return NextResponse.json({
      ok: true,
      result: {
        id: company.id,
        name: company.name,
        domain: company.domain,
        website: company.website,
        country: company.country,
        industry: company.classification?.industry ?? company.industry,
        companyClass: company.companyClass,
        confidence: company.confidence,
        sourceCount: company.sourceCount,
        lastVerifiedAt: company.lastVerifiedAt,
        sources: [...new Set(company.sourceProvenance.map((p) => p.sourceId))],
        identifiers: company.identifiers,
        topics: company.topics,
        description: company.description,
        changes,
        signals: signal
          ? Object.entries(signal.signals).map(([kind, value]) => ({
              id: `${signal.id}:${kind}`,
              kind,
              value,
            }))
          : [],
      },
      ...(await consoleSnapshot(accountId)),
    });
  }

  if (action === "ask") {
    const text = String(body.q ?? body.query ?? body.text ?? "").trim();
    if (!text) return jsonError("q is required");
    const account = await store.getAccount(accountId);
    if (account?.killSwitch) return jsonError("Account paused", 423, "kill_switch");
    const { launchAsk } = await import("@/lib/noro-data/launch-ask");
    const product = isNoroProductId(body.product) ? body.product : "intelligence";
    const blocked: { code?: "account_paused" | "rate_limited" | "plan_limit" } = {};
    const result = await launchAsk(store, accountId, text, product, undefined, { blocked });
    if (!result) {
      if (blocked.code === "rate_limited") return jsonError("Too many asks. Wait a minute and try again.", 429, "rate_limited");
      if (blocked.code === "account_paused") return jsonError("Account paused", 423, "kill_switch");
      const { LAUNCH_OFFERS } = await import("@/lib/noro-data/launch-offers");
      return jsonError(`${LAUNCH_OFFERS[product as keyof typeof LAUNCH_OFFERS]?.name ?? "This product"} allowance is unavailable or exhausted. Start a trial or manage billing.`, 402, "plan_limit");
    }
    return NextResponse.json({ ok: true, result, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "verify_analysis") {
    const account = await store.getAccount(accountId);
    if (account?.killSwitch) return jsonError("Account paused", 423, "kill_switch");
    const { verifyAnalysis } = await import("@/lib/noro-data/verify/analysis");
    const result = await verifyAnalysis(store, accountId, { lei: typeof body.lei === "string" ? body.lei : undefined, query: typeof body.query === "string" ? body.query : undefined });
    if (!result.ok) return jsonError(result.code === "intelligence_plan_required" ? "AI analysis uses your NORO Intelligence allowance. Start an Intelligence trial or manage billing." : result.code === "rate_limited" ? "Too many analysis requests. Wait a minute and try again." : result.code === "kill_switch" ? "Account paused" : "Verification could not be re-read for analysis.", result.status, result.code);
    return NextResponse.json({ ok: true, result: { verified: result.verified, ask: result.ask }, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "gtm_list") {
    const { listCampaigns, listPipeline, listInbox, listDeliveryEvents } = await import("@/lib/noro-data/gtm");
    const { publicSenderSnapshot } = await import("@/lib/noro-data/sender");
    const sender = publicSenderSnapshot();
    return NextResponse.json({
      ok: true,
      result: {
        campaigns: await listCampaigns(store, accountId),
        pipeline: await listPipeline(store, accountId),
        inbox: await listInbox(store, accountId),
        events: await listDeliveryEvents(store, accountId),
        senderConnected: sender.senderConnected,
        sender: sender,
        note: sender.note,
      },
      ...(await consoleSnapshot(accountId)),
    });
  }

  if (action === "sender_verify") {
    const { verifySender, publicSenderSnapshot } = await import("@/lib/noro-data/sender");
    const verified = await verifySender();
    return NextResponse.json({
      ok: verified.ok,
      result: { ...verified, ...publicSenderSnapshot() },
      ...(await consoleSnapshot(accountId)),
    });
  }

  if (action === "gtm_create") {
    const { createCampaign } = await import("@/lib/noro-data/gtm");
    const campaign = await createCampaign(store, accountId, {
      name: String(body.name ?? "Untitled campaign"),
      listId: body.listId ? String(body.listId) : null,
    });
    return NextResponse.json({ ok: true, result: { campaign }, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "gtm_update") {
    const { updateCampaign } = await import("@/lib/noro-data/gtm");
    const campaign = await updateCampaign(store, accountId, String(body.campaignId ?? ""), {
      name: body.name ? String(body.name) : undefined,
      listId: body.listId === undefined ? undefined : body.listId ? String(body.listId) : null,
      steps: Array.isArray(body.steps) ? (body.steps as never) : undefined,
    });
    if (!campaign) return jsonError("Campaign not found", 404);
    return NextResponse.json({ ok: true, result: { campaign }, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "gtm_send" || action === "gtm_schedule") {
    return jsonError("Outreach is off for this launch.", 403, "outreach_disabled");
  }

  if (action === "premium_enrich") {
    return jsonError("Contact enrichment is not included in current NORO plans. Nothing was charged.", 403, "contacts_not_included");
  }

  if (action === "pipeline_upsert") {
    const { upsertPipelineCard } = await import("@/lib/noro-data/gtm");
    const companyId = String(body.companyId ?? body.entityId ?? "").trim();
    const name = String(body.name ?? companyId).slice(0, 120);
    if (!companyId) return jsonError("companyId required");
    const column =
      body.column === "enriched" ||
      body.column === "contacted" ||
      body.column === "replied" ||
      body.column === "won"
        ? body.column
        : "discovered";
    await upsertPipelineCard(store, accountId, {
      id: String(body.id ?? companyId),
      companyId,
      name,
      column,
    });
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "signout") {
    const jar = await cookies();
    jar.delete(SESSION_COOKIE);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
    return res;
  }

  return jsonError("Unknown action");
}
