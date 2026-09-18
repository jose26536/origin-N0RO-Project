"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { CapabilitySpec, IntelligencePlanId, NoroProductId } from "@/lib/noro-data/types";
import {
  INTELLIGENCE_PLANS,
  NORO_PRODUCTS,
  ONBOARDING_CHOICES,
  productById,
} from "@/lib/noro-data/products";
import { PlaygroundPanel } from "@/components/noro-data/PlaygroundPanel";
import { AskNoro } from "@/components/noro-data/AskNoro";
import { CompanyProfile, type CompanyDetail } from "@/components/noro-data/CompanyProfile";
import { CompanyRow, CreditIndicator } from "@/components/noro-data/ds";
import {
  NdAlert,
  NdButton,
  NdCard,
  NdCode,
  NdDialog,
  NdEmpty,
  NdInput,
  NdMetric,
  NdTabs,
} from "@/components/noro-data/ui";

export type ConsoleSnap = {
  account: {
    id: string;
    email: string;
    plan: string;
    planLabel?: string;
    creditBalance: number;
    paidCentsLifetime: number;
    preferredProduct?: NoroProductId | null;
    intelligencePlan?: IntelligencePlanId;
  };
  keys: Array<{
    id: string;
    name: string;
    prefix: string;
    revokedAt: string | null;
    createdAt: string;
    lastUsedAt: string | null;
    plaintextOnce: string | null;
  }>;
  usage: Array<{
    id: string;
    endpoint: string;
    status: string;
    credits: number;
    cacheHit: boolean;
    origin?: string;
    errorCode?: string;
    createdAt: string;
    latencyMs?: number;
  }>;
  lists?: Array<{
    id: string;
    name: string;
    product: string;
    createdAt: string;
    items: Array<{
      id: string;
      kind: string;
      entityId: string;
      payload: Record<string, unknown>;
      createdAt: string;
    }>;
  }>;
  intelligence?: {
    planId: IntelligencePlanId;
    plan: (typeof INTELLIGENCE_PLANS)[number];
    plans: typeof INTELLIGENCE_PLANS;
  };
  nearCeiling: boolean;
  hasPassword?: boolean;
  activated?: boolean;
  stats?: {
    requests: number;
    errors: number;
    creditsUsed: number;
    creditsRemaining: number;
    origins: Record<string, number>;
  };
  capabilities: CapabilitySpec[];
  packs: ReadonlyArray<{ id: string; credits: number; priceUsd: number }>;
  billing?: { mode: string; configured: boolean; notice: string; blocked: string | null };
};

const API_TABS = ["Overview", "Ask NORO", "API Explorer", "Usage", "API Keys", "Billing"] as const;
const LEADS_TABS = ["Ask NORO", "Search", "Companies", "People", "Lists", "Usage", "Billing"] as const;
const INTEL_TABS = [
  "Ask NORO",
  "Overview",
  "Trends",
  "Companies",
  "Signals",
  "Rankings",
  "Watchlists",
  "Search",
  "History",
  "Billing",
] as const;

function tabFromQuery(product: NoroProductId, raw: string | null) {
  const value = (raw ?? "").toLowerCase();
  if (product === "api") {
    if (value === "ask") return "Ask NORO";
    if (value === "explorer") return "API Explorer";
    if (value === "keys") return "API Keys";
    if (value === "usage") return "Usage";
    if (value === "billing") return "Billing";
    return "Overview";
  }
  if (product === "leads") {
    if (value === "ask") return "Ask NORO";
    if (value === "companies") return "Companies";
    if (value === "people") return "People";
    if (value === "lists") return "Lists";
    if (value === "usage") return "Usage";
    if (value === "billing") return "Billing";
    return "Search";
  }
  if (value === "ask") return "Ask NORO";
  if (value === "trends") return "Trends";
  if (value === "companies") return "Companies";
  if (value === "signals") return "Signals";
  if (value === "rankings") return "Rankings";
  if (value === "watchlists") return "Watchlists";
  if (value === "search") return "Search";
  if (value === "history") return "History";
  if (value === "billing") return "Billing";
  return "Overview";
}

export function ProductApp({
  product,
  initial,
  allowOnboarding = false,
}: {
  product: NoroProductId;
  initial: ConsoleSnap | null;
  allowOnboarding?: boolean;
}) {
  const spec = productById(product)!;
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("session_id")
      ? "signin"
      : "signup",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [snap, setSnap] = useState<ConsoleSnap | null>(initial);
  const [tab, setTab] = useState(() => tabFromQuery(product, searchParams.get("tab")));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState<null | { type: "revoke" | "rotate"; keyId: string }>(null);
  const [intel, setIntel] = useState("");
  const [query, setQuery] = useState(product === "leads" ? "OpenAI" : "EUR");
  const [listName, setListName] = useState("Pipeline");
  const [preview, setPreview] = useState<null | {
    credits: number;
    customerPriceUsd: number;
    providerCostUsd: number;
    sufficient: boolean;
    note: string;
  }>(null);
  const [profile, setProfile] = useState<CompanyDetail | null>(null);
  const [companies, setCompanies] = useState<CompanyDetail[]>([]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/noro-data/console", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as ConsoleSnap & {
        ok: boolean;
        error?: string;
        result?: unknown;
        preview?: {
          credits: number;
          customerPriceUsd: number;
          providerCostUsd: number;
          sufficient: boolean;
          note: string;
        };
      };
      if (!res.ok || json.ok === false) {
        setError(json.error ?? "Request failed");
        return json;
      }
      setSnap(json);
      return json;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const sessionId = searchParams.get("session_id");
    if (!sessionId) return;
    void fetch("/api/noro-data/billing/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId }),
    })
      .then((res) => res.json())
      .then((json) => {
        if (json?.account && json?.ok !== false) setSnap(json);
        if (json?.ok === false && json.code !== "no_session") {
          setError(json.code ?? "Payment confirm failed");
        }
      })
      .catch(() => setError("Payment confirm failed"));
  }, [searchParams]);

  const needsOnboarding = Boolean(
    allowOnboarding && snap && !snap.account.preferredProduct,
  );
  const activeKey = snap?.keys.find((k) => !k.revokedAt);
  const sampleKey = activeKey?.plaintextOnce ?? "noro_YOUR_KEY";
  const curl = `curl -sS https://n0ro.com/api/v1/noro-data/fx/latest \\\n  -H "Authorization: Bearer ${sampleKey}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"base":"EUR"}'`;
  const firstKey = useMemo(
    () => snap?.keys.find((k) => k.plaintextOnce && !k.revokedAt) ?? null,
    [snap],
  );
  const tabs = product === "api" ? API_TABS : product === "leads" ? LEADS_TABS : INTEL_TABS;

  if (!snap) {
    return (
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--noro-accent)]">{spec.name}</p>
          <h1 className="mt-2 text-[2rem] font-black tracking-tight text-white sm:text-[2.4rem]">
            {mode === "signup" ? "Create your NORO account" : "Sign in"}
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-[var(--noro-text-muted)]">
            One account for API, Leads, and Intelligence. Shared wallet. Separate product UX. Same canonical company IDs.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#0e1118] p-5 sm:p-6">
        <div className="flex gap-2 text-[13px]">
          <button type="button" className={mode === "signup" ? "text-white" : "text-[#6b7280]"} onClick={() => setMode("signup")}>
            Create account
          </button>
          <span className="text-[#6b7280]">/</span>
          <button type="button" className={mode === "signin" ? "text-white" : "text-[#6b7280]"} onClick={() => setMode("signin")}>
            Sign in
          </button>
        </div>
        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void post({ action: mode, email, password, product });
          }}
        >
          <NdInput type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          <NdInput
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ characters)"
          />
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <NdButton type="submit" disabled={busy} className="w-full">
            {mode === "signup" ? "Create account" : "Sign in"}
          </NdButton>
        </form>
        </div>
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--noro-accent)]">Get started</p>
        <h1 className="mt-2 font-display text-4xl text-white">What do you want to do?</h1>
        <p className="mt-3 text-[14px] text-[var(--noro-text-muted)]">
          This only chooses the first product. You can switch later.
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {ONBOARDING_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              disabled={busy}
              onClick={() => {
                void post({ action: "set_product", product: choice.id }).then(() => {
                  window.location.href = productById(choice.id)?.href ?? "/data/api";
                });
              }}
              className="rounded-xl border border-[var(--noro-border)] bg-[var(--noro-surface)] p-4 text-left hover:border-[var(--noro-accent)]/50"
            >
              <p className="text-sm font-semibold text-white">{choice.title}</p>
              <p className="mt-2 text-[12px] leading-relaxed text-[var(--noro-text-muted)]">{choice.body}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  async function runIntel(resource: string, input: Record<string, unknown> = {}, method = "GET", id?: string) {
    const json = await post({ action: "intel", resource, input, method, id });
    const payload = (json as { result?: unknown } | undefined)?.result ?? json;
    setIntel(JSON.stringify(payload, null, 2));
    const extracted = extractCompanies(payload);
    if (extracted.length) {
      setCompanies(extracted);
      setProfile(extracted[0] ?? null);
    }
  }

  async function runGateway(category: string, endpointAction: string, input: Record<string, unknown>) {
    const json = await post({ action: "playground", category, endpointAction, input });
    const payload = (json as { result?: unknown }).result ?? json;
    setIntel(JSON.stringify(payload, null, 2));
    const extracted = extractCompanies(payload);
    if (extracted.length) {
      setCompanies(extracted);
      setProfile(extracted[0] ?? null);
    }
    return payload;
  }

  async function openCompany(id: string, fallback?: CompanyDetail) {
    const json = await post({ action: "company_detail", entityId: id });
    const result = (json as { result?: CompanyDetail } | undefined)?.result;
    setProfile(result ?? fallback ?? null);
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--noro-accent)]">
            {spec.name} · {snap.account.email}
          </p>
          <h1 className="text-[28px] font-black tracking-tight text-white sm:text-[34px]">{spec.tagline}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CreditIndicator credits={snap.account.creditBalance} />
          {NORO_PRODUCTS.filter((p) => p.id !== product).map((p) => (
            <Link key={p.id} href={p.href} className="rounded-lg px-3 py-2 text-[12px] text-[var(--noro-text-muted)] hover:text-white">
              {p.name}
            </Link>
          ))}
          <NdButton type="button" variant="ghost" onClick={() => void post({ action: "signout" }).then(() => setSnap(null))}>
            Sign out
          </NdButton>
        </div>
      </header>

      {snap.nearCeiling ? (
        <div className="mb-6">
          <NdAlert tone="warn">Prepaid credits are low. Open Billing. Live charges are refused.</NdAlert>
        </div>
      ) : null}

      <NdTabs tabs={tabs} value={tab} onChange={(t) => setTab(t as typeof tab)} />

      {tab === "Ask NORO" ? (
        <div className="mt-6">
          <AskNoro
            product={product}
            busy={busy}
            onAsk={async ({ q, refine, product: p }) => {
              const json = await post({ action: "ask", q, refine, product: p });
              const result = (json as { result?: Record<string, unknown> } | undefined)?.result;
              return (result as {
                interpreted?: {
                  version: string;
                  product: string;
                  filters: Record<string, unknown>;
                  limit: number;
                  evidence: string[];
                  historicalCondition: string | null;
                };
                filters?: Record<string, unknown>;
                results?: Array<{
                  id: string;
                  name: string;
                  domain: string | null;
                  country: string | null;
                  industry: string | null;
                  companyClass: string;
                  confidence: number;
                  freshness: string;
                  sources: string[];
                  whyMatched: string[];
                  qualityScore: number;
                }>;
                coverage?: { canonicalCompanies: number; matched: number };
                inventedRows?: boolean;
                storeFirst?: boolean;
              } | null) ?? null;
            }}
            onSave={(hit) => {
              const listId = snap.lists?.[0]?.id;
              if (!listId) {
                void post({ action: "save_list", name: listName || "Ask NORO", product }).then((created) => {
                  const id = (created as { lists?: Array<{ id: string }> }).lists?.at(-1)?.id;
                  if (id) {
                    void post({
                      action: "save_list_item",
                      listId: id,
                      kind: "company",
                      entityId: hit.id,
                      payload: hit,
                    });
                  }
                });
                return;
              }
              void post({
                action: "save_list_item",
                listId,
                kind: "company",
                entityId: hit.id,
                payload: hit,
              });
            }}
            onOpen={(hit) => {
              void openCompany(hit.id, {
                id: hit.id,
                name: hit.name,
                domain: hit.domain,
                country: hit.country,
                industry: hit.industry,
                companyClass: hit.companyClass,
                confidence: hit.confidence,
                lastVerifiedAt: hit.freshness,
                sources: hit.sources,
              });
            }}
          />
          {profile && tab === "Ask NORO" ? (
            <div className="mt-4">
              <CompanyProfile company={profile} />
            </div>
          ) : null}
        </div>
      ) : null}

      {product === "api" && tab === "Overview" ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-3 sm:grid-cols-4">
            <NdMetric label="Requests" value={String(snap.stats?.requests ?? 0)} />
            <NdMetric label="Credits" value={String(snap.account.creditBalance)} />
            <NdMetric label="Errors" value={String(snap.stats?.errors ?? 0)} hint="Backed by usage ledger only." />
            <NdMetric label="Origins" value={String(Object.values(snap.stats?.origins ?? {}).reduce((a, b) => a + b, 0))} />
          </div>
          <NdCard>
            <h2 className="text-[15px] font-semibold">Quickstart</h2>
            <p className="mt-1 text-[13px] text-[var(--noro-text-muted)]">
              API key creation is free. You pay for successful usage. Authenticate with{" "}
              <code className="text-white">Authorization: Bearer noro_…</code>
            </p>
            {firstKey?.plaintextOnce ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <code className="rounded-md bg-black px-3 py-2 font-mono text-[12px] text-emerald-200">
                  {firstKey.plaintextOnce}
                </code>
                <NdButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(firstKey.plaintextOnce!);
                    setCopied(true);
                  }}
                >
                  {copied ? "Copied" : "Copy key"}
                </NdButton>
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-[#6b7280]">Secret shown once at creation. Rotate to mint a new one.</p>
            )}
            <div className="mt-4">
              <NdCode>{curl}</NdCode>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <NdButton type="button" onClick={() => setTab("API Explorer")}>
                Open API Explorer
              </NdButton>
              <Link href="/data/docs" className="rounded-lg px-3 py-2 text-[13px] text-[var(--noro-text-muted)] hover:text-white">
                Docs
              </Link>
              <Link href="/data/sources" className="rounded-lg px-3 py-2 text-[13px] text-[var(--noro-text-muted)] hover:text-white">
                Sources
              </Link>
            </div>
          </NdCard>
        </div>
      ) : null}

      {product === "api" && tab === "API Explorer" ? (
        <div className="mt-6">
          <PlaygroundPanel
            capabilities={snap.capabilities}
            busy={busy}
            onRun={async (opts) => {
              const json = await post({ action: "playground", ...opts });
              const failed = !json || (json as { ok?: boolean }).ok === false;
              return {
                status: failed ? 400 : 200,
                result: ((json as { result?: Record<string, unknown> }).result ?? json) as Record<string, unknown>,
              };
            }}
          />
        </div>
      ) : null}

      {product === "api" && tab === "API Keys" ? (
        <KeysPanel snap={snap} post={post} setDialog={setDialog} />
      ) : null}

      {product === "leads" && (tab === "Search" || tab === "Companies" || tab === "People") ? (
        <div className="mt-6 space-y-4">
          <NdCard>
            <h2 className="text-[15px] font-semibold">{tab}</h2>
            <p className="mt-1 text-[13px] text-[var(--noro-text-muted)]">
              Store-first search. Apollo/Coresignal only after cost preview and confirmation. Emails are never fabricated.
            </p>
            <NdInput className="mt-3" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Company, domain, or person" />
            <div className="mt-3 flex flex-wrap gap-2">
              <NdButton
                type="button"
                disabled={busy}
                onClick={() => {
                  if (tab === "People") void runGateway("people", "search", { q: query });
                  else if (tab === "Search") void runGateway("leads", "search", { q: query });
                  else void runGateway("companies", "search", { q: query });
                }}
              >
                Search
              </NdButton>
              <NdButton
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={async () => {
                  const json = await post({
                    action: "enrich_preview",
                    kind: tab === "People" ? "contact_enrichment" : "company_profile",
                    providerCostUsd: tab === "People" ? 0.04 : 0.01,
                  });
                  if (json && "preview" in json && json.preview) setPreview(json.preview);
                }}
              >
                Preview enrich cost
              </NdButton>
              <NdButton
                type="button"
                variant="secondary"
                disabled={busy || !preview?.sufficient}
                onClick={() => {
                  if (tab === "People") void runGateway("people", "search", { q: query, enrich: true });
                  else void runGateway("companies", "profile", { domain: query, q: query });
                }}
              >
                Confirm enrich
              </NdButton>
            </div>
            {preview ? (
              <p className="mt-3 text-[12px] text-[var(--noro-text-muted)]">
                Estimate {preview.credits} credits (${preview.customerPriceUsd.toFixed(4)}) · provider ${preview.providerCostUsd.toFixed(4)}.{" "}
                {preview.sufficient ? "Balance covers this." : "Insufficient balance — 402, no provider call."} {preview.note}
              </p>
            ) : null}
          </NdCard>
          {companies.length ? (
            <div className="overflow-hidden rounded-xl border border-white/8">
              {companies.map((company) => (
                <CompanyRow
                  key={company.id}
                  name={company.name}
                  id={company.id}
                  domain={company.domain}
                  location={company.country}
                  industry={company.industry}
                  confidence={company.confidence}
                  sources={company.sources}
                  freshness={company.lastVerifiedAt}
                  onOpen={() => void openCompany(company.id, company)}
                />
              ))}
            </div>
          ) : (
            <NdEmpty
              title="No result selected"
              body="Search a real company or person. If coverage is limited, this stays empty."
              actions={[{ href: "/data/leads?tab=ask", label: "Ask NORO", primary: true }]}
            />
          )}
          {profile ? <CompanyProfile company={profile} /> : null}
          <div className="flex flex-wrap gap-2">
            <NdButton
              type="button"
              disabled={busy || !profile}
              onClick={async () => {
                if (!profile) return;
                const lists = snap.lists ?? [];
                let listId = lists[0]?.id;
                if (!listId) {
                  const created = (await post({ action: "save_list", name: listName, product: "leads" })) as ConsoleSnap;
                  listId = created.lists?.[0]?.id ?? "";
                }
                if (!listId) return;
                await post({
                  action: "save_list_item",
                  listId,
                  kind: tab === "People" ? "person" : "company",
                  entityId: profile.id,
                  payload: profile as unknown as Record<string, unknown>,
                });
              }}
            >
              Save to list
            </NdButton>
          </div>
          {intel ? (
            <pre className="max-h-[240px] overflow-auto rounded-2xl border border-[var(--noro-border)] bg-black p-4 font-mono text-[11px] text-emerald-200">
              {intel}
            </pre>
          ) : null}
        </div>
      ) : null}

      {product === "leads" && tab === "Lists" ? (
        <div className="mt-6 space-y-4">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void post({ action: "save_list", name: listName, product: "leads" });
            }}
          >
            <NdInput className="max-w-xs" value={listName} onChange={(e) => setListName(e.target.value)} placeholder="List name" />
            <NdButton type="submit" disabled={busy}>
              Create list
            </NdButton>
          </form>
          {(snap.lists ?? []).length === 0 ? (
            <NdEmpty
              title="No companies are being tracked yet."
              body="Save a real search or Ask NORO result into a list. This is not a CRM."
              actions={[
                { href: "/data/leads", label: "Search companies", primary: true },
                { href: "/data/leads?tab=ask", label: "Ask NORO" },
              ]}
            />
          ) : (
            (snap.lists ?? []).map((list) => (
              <NdCard key={list.id}>
                <h3 className="text-sm font-semibold">{list.name}</h3>
                <p className="text-[12px] text-[#6b7280]">{list.items.length} items · REAL DATA only</p>
                {list.items.length === 0 ? (
                  <p className="mt-2 text-[13px] text-[var(--noro-text-muted)]">Empty list.</p>
                ) : (
                  <ul className="mt-3 space-y-1 text-[13px]">
                    {list.items.map((item) => (
                      <li key={item.id}>
                        {item.kind} · {item.entityId}
                      </li>
                    ))}
                  </ul>
                )}
              </NdCard>
            ))
          )}
        </div>
      ) : null}

      {product === "intelligence" && tab === "Overview" ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <NdMetric label="Plan" value={snap.intelligence?.plan.name ?? "Trial"} hint={snap.intelligence?.plan.note} />
            <NdMetric label="Watchlists" value={String(snap.intelligence?.plan.watchlists ?? 1)} />
            <NdMetric label="History days" value={String(snap.intelligence?.plan.historyDays ?? 14)} />
          </div>
          <NdCard>
            <h2 className="text-[15px] font-semibold">Track change. Find momentum.</h2>
            <p className="mt-2 text-[13px] text-[var(--noro-text-muted)]">
              Live historical corpus is ECB reference rates and World Bank indicators, plus any licensed observations already in the NORO store. Rankings are derived. Nothing is fabricated.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <NdButton type="button" onClick={() => void runIntel("trends", { topic: "fx_pair" })}>
                Load trends
              </NdButton>
              <NdButton type="button" variant="secondary" onClick={() => void runIntel("rankings", {})}>
                Load rankings
              </NdButton>
              <NdButton type="button" variant="secondary" onClick={() => void runIntel("changes", {})}>
                Load signals
              </NdButton>
            </div>
          </NdCard>
          <pre className="max-h-[360px] overflow-auto rounded-2xl border border-[var(--noro-border)] bg-black p-4 font-mono text-[11px] text-emerald-200">
            {intel || "// intelligence response from stored observations"}
          </pre>
        </div>
      ) : null}

      {product === "intelligence" &&
      tab !== "Overview" &&
      tab !== "Billing" &&
      tab !== "Usage" ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <NdCard>
            <h2 className="text-[15px] font-semibold">{tab}</h2>
            <p className="mt-1 text-[13px] text-[var(--noro-text-muted)]">
              Plan {snap.intelligence?.plan.name}. Limits are configuration-driven. Dollar prices are TEST ASSUMPTIONS.
            </p>
            {tab === "Search" || tab === "Companies" || tab === "History" ? (
              <NdInput className="mt-3" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="EUR or domain" />
            ) : null}
            <NdButton
              className="mt-3"
              type="button"
              disabled={busy}
              onClick={() => {
                if (tab === "Trends") void runIntel("trends", { topic: "fx_pair" });
                if (tab === "Companies") {
                  const q = query || "ecb.europa.eu";
                  if (q.includes(".")) void runIntel("companies", { domain: q }, "GET", q);
                  else void runIntel("companies", { q }, "GET", "search");
                }
                if (tab === "Signals") void runIntel("changes", {});
                if (tab === "Rankings") void runIntel("rankings", {});
                if (tab === "Watchlists")
                  void runIntel("watchlists", { name: "core", targets: [{ key: "fxpair:EUR/USD", type: "fx_pair" }] }, "POST");
                if (tab === "Search") void runIntel("search", { query });
                if (tab === "History") void runIntel("entities", { q: query });
              }}
            >
              Run {tab.toLowerCase()}
            </NdButton>
          </NdCard>
          <pre className="max-h-[480px] overflow-auto rounded-2xl border border-[var(--noro-border)] bg-black p-4 font-mono text-[11px] text-emerald-200">
            {intel || "// real intelligence payload"}
          </pre>
          {companies.length ? (
            <div className="lg:col-span-2 overflow-hidden rounded-xl border border-white/8">
              {companies.map((company) => (
                <CompanyRow
                  key={company.id}
                  name={company.name}
                  id={company.id}
                  domain={company.domain}
                  location={company.country}
                  industry={company.industry}
                  confidence={company.confidence}
                  sources={company.sources}
                  freshness={company.lastVerifiedAt}
                  onOpen={() => void openCompany(company.id, company)}
                />
              ))}
            </div>
          ) : null}
          {profile && product === "intelligence" ? (
            <div className="lg:col-span-2">
              <CompanyProfile company={profile} />
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === "Usage" ? <UsagePanel product={product} snap={snap} /> : null}

      {tab === "Billing" ? (
        <BillingPanel product={product} snap={snap} busy={busy} setError={setError} />
      ) : null}

      {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}

      <NdDialog
        open={Boolean(dialog)}
        title={dialog?.type === "revoke" ? "Revoke this key?" : "Rotate this key?"}
        body={
          dialog?.type === "revoke"
            ? "Calls with this secret will fail immediately. This cannot be undone."
            : "The current secret stops working. A new noro_ key will be shown once."
        }
        confirmLabel={dialog?.type === "revoke" ? "Revoke" : "Rotate"}
        danger={dialog?.type === "revoke"}
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (!dialog) return;
          void post({
            action: dialog.type === "revoke" ? "revoke_key" : "rotate_key",
            keyId: dialog.keyId,
          }).then(() => setDialog(null));
        }}
      />
    </div>
  );
}

function extractCompanies(payload: unknown): CompanyDetail[] {
  const root = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === "object" ? (root.data as Record<string, unknown>) : root;
  const list = [data.companies, data.results, data.items].find(Array.isArray) as unknown[] | undefined;
  if (!list) return [];
  return list.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const ids = item.providerIds && typeof item.providerIds === "object" ? (item.providerIds as Record<string, unknown>) : {};
    const id = String(item.entityId ?? item.id ?? ids.noro ?? "");
    const name = String(item.name ?? "");
    if (!id && !name) return [];
    const provenance = item.provenance && typeof item.provenance === "object" ? (item.provenance as Record<string, unknown>) : {};
    const source =
      typeof item.source === "string"
        ? item.source
        : typeof provenance.source === "string"
          ? provenance.source
          : null;
    const company: CompanyDetail = {
      id: id || name,
      name: name || id,
      domain: typeof item.domain === "string" ? item.domain : null,
      country: typeof item.country === "string" ? item.country : null,
      industry: typeof item.industry === "string" ? item.industry : null,
      confidence: typeof item.confidence === "number" ? item.confidence : null,
      sources: source ? [source] : Array.isArray(item.sources) ? item.sources.map(String) : [],
      lastVerifiedAt: typeof item.observedAt === "string" ? item.observedAt : null,
    };
    return [company];
  });
}

function KeysPanel({
  snap,
  post,
  setDialog,
}: {
  snap: ConsoleSnap;
  post: (body: Record<string, unknown>) => Promise<unknown>;
  setDialog: (d: { type: "revoke" | "rotate"; keyId: string }) => void;
}) {
  return (
    <div className="mt-6 space-y-4">
      <NdAlert tone="info">
        API key creation is free. Keys share one prepaid balance. Plaintext is shown once. NORO stores a SHA-256 hash.
      </NdAlert>
      <NdButton type="button" onClick={() => void post({ action: "issue_key", name: "key" })}>
        Issue key
      </NdButton>
      {snap.keys.length === 0 ? (
        <NdEmpty
          title="No API keys yet."
          body="Create your first noro_ key and run a request."
          actions={[
            { href: "/data/api?tab=keys", label: "Create API Key", primary: true },
            { href: "/data/api?tab=explorer", label: "Open Playground" },
          ]}
        />
      ) : (
        snap.keys.map((k) => (
          <NdCard key={k.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-white">{k.name}</p>
              <p className="mt-1 font-mono text-[12px] text-violet-200">{k.plaintextOnce ?? `${k.prefix}…`}</p>
              <p className="mt-2 text-[12px] text-[#6b7280]">
                {k.revokedAt ? `Revoked ${k.revokedAt}` : `Created ${k.createdAt.slice(0, 10)}`}
              </p>
            </div>
            {!k.revokedAt ? (
              <div className="flex gap-2">
                <NdButton type="button" variant="secondary" onClick={() => setDialog({ type: "rotate", keyId: k.id })}>
                  Rotate
                </NdButton>
                <NdButton type="button" variant="danger" onClick={() => setDialog({ type: "revoke", keyId: k.id })}>
                  Revoke
                </NdButton>
              </div>
            ) : null}
          </NdCard>
        ))
      )}
    </div>
  );
}

function UsagePanel({ product, snap }: { product: NoroProductId; snap: ConsoleSnap }) {
  const rows =
    product === "leads"
      ? snap.usage.filter((u) => /compan|people|lead/i.test(u.endpoint))
      : product === "intelligence"
        ? snap.usage.filter((u) => /trend|rank|watch|signal|intel|change/i.test(u.endpoint))
        : snap.usage;
  const display = rows.length ? rows : snap.usage;
  return (
    <div className="mt-6">
      {display.length === 0 ? (
        <NdEmpty
          title="No API usage yet."
          body={
            product === "api"
              ? "Create your first noro_ key and run a request."
              : product === "leads"
                ? "Search a company or person. Metrics come from the usage ledger."
                : "Load a trend or create a watchlist."
          }
          actions={
            product === "api"
              ? [
                  { href: "/data/api?tab=keys", label: "Create API Key", primary: true },
                  { href: "/data/api?tab=explorer", label: "Open Playground" },
                ]
              : product === "leads"
                ? [{ href: "/data/leads", label: "Search", primary: true }]
                : [{ href: "/data/intelligence?tab=watchlists", label: "Create Watchlist", primary: true }]
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
              <tr>
                <th className="py-2 pr-4">When</th>
                <th className="py-2 pr-4">Endpoint</th>
                <th className="py-2 pr-4">Origin</th>
                <th className="py-2">Credits</th>
              </tr>
            </thead>
            <tbody>
              {display.map((u) => (
                <tr key={u.id} className="border-t border-[var(--noro-border)]">
                  <td className="py-2 pr-4 text-[var(--noro-text-muted)]">{u.createdAt.slice(11, 19)}</td>
                  <td className="py-2 pr-4">{u.endpoint}</td>
                  <td className="py-2 pr-4">{u.origin ?? (u.cacheHit ? "STORE_HIT" : u.status)}</td>
                  <td className="py-2">{u.credits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function BillingPanel({
  product,
  snap,
  busy,
  setError,
}: {
  product: NoroProductId;
  snap: ConsoleSnap;
  busy: boolean;
  setError: (value: string | null) => void;
}) {
  if (product === "intelligence") {
    return (
      <div className="mt-6 space-y-4">
        <NdAlert tone="info">{snap.billing?.notice ?? "TEST MODE — Stripe test keys only."} Plan prices are ASSUMPTIONS.</NdAlert>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {(snap.intelligence?.plans ?? INTELLIGENCE_PLANS).map((plan) => (
            <NdCard key={plan.id}>
              <p className="text-[12px] uppercase tracking-[0.14em] text-[var(--noro-text-muted)]">{plan.name}</p>
              <p className="mt-2 font-display text-3xl text-white">
                {plan.monthlyUsd == null ? "Custom" : plan.monthlyUsd === 0 ? "Free" : `$${plan.monthlyUsd}`}
              </p>
              <p className="mt-2 text-[12px] text-[#6b7280]">
                {plan.watchlists} watchlists · {plan.historyDays} day history
              </p>
              <NdButton
                type="button"
                className="mt-4 w-full"
                disabled={busy || plan.id === "enterprise" || (plan.id !== "trial" && snap.billing?.configured === false)}
                onClick={async () => {
                  if (plan.id === "trial") {
                    await fetch("/api/noro-data/console", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "set_intelligence_plan", planId: "trial" }),
                    });
                    window.location.reload();
                    return;
                  }
                  const res = await fetch("/api/noro-data/billing/checkout", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ product: "intelligence", planId: plan.id }),
                  });
                  const json = (await res.json()) as { ok?: boolean; url?: string; code?: string; activated?: string };
                  if (json.ok && json.url) {
                    window.location.href = json.url;
                    return;
                  }
                  setError(json.code ?? "Checkout unavailable");
                }}
              >
                {plan.id === "enterprise"
                  ? "Contact sales"
                  : plan.id === snap.intelligence?.planId
                    ? "Current plan"
                    : snap.billing?.configured || plan.id === "trial"
                      ? "TEST subscribe"
                      : "Stripe TEST not configured"}
              </NdButton>
            </NdCard>
          ))}
        </div>
        <p className="text-[12px] text-[#6b7280]">Shared prepaid wallet still funds paid upstream calls inside Intelligence.</p>
      </div>
    );
  }
  return (
    <div className="mt-6 space-y-4">
      <NdMetric
        label="Prepaid balance"
        value={`${snap.account.creditBalance.toLocaleString()} credits`}
        hint={product === "leads" ? "Result/usage pricing. 50% is a floor, not a ceiling." : "PAYG. Key creation is free."}
      />
      <p className="text-[13px] text-[var(--noro-text-muted)]">
        {snap.billing?.notice ?? "TEST MODE — Stripe test keys only."} Shared across API and Leads keys.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {snap.packs.map((p) => (
          <NdCard key={p.id}>
            <p className="text-[12px] uppercase tracking-[0.14em] text-[var(--noro-text-muted)]">Prepaid pack</p>
            <p className="mt-2 font-display text-3xl text-white">{p.credits.toLocaleString()}</p>
            <p className="text-[13px] text-[var(--noro-text-muted)]">${p.priceUsd} USD</p>
            <NdButton
              type="button"
              className="mt-4 w-full"
              disabled={busy || snap.billing?.configured === false}
              onClick={async () => {
                const res = await fetch("/api/noro-data/billing/checkout", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ packId: p.id }),
                });
                const json = (await res.json()) as { ok?: boolean; url?: string; code?: string };
                if (json.ok && json.url) {
                  window.location.href = json.url;
                  return;
                }
                setError(json.code ?? "Checkout unavailable");
              }}
            >
              {snap.billing?.configured ? "TEST checkout" : "Stripe TEST not configured"}
            </NdButton>
          </NdCard>
        ))}
      </div>
    </div>
  );
}
