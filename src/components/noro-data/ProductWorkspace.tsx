"use client";
import { billingRecoveryCopy } from "@/lib/noro-data/billing-recovery-copy";

import { OutreachPanel } from "./OutreachPanel";
import Link from "next/link";
import { checkoutAvailable, isTestBilling, TEST_BILLING_NOTICE } from "@/lib/noro-data/billing-mode";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useRef } from "react";
import { isLaunchProduct } from "@/lib/noro-data/launch-catalog";
import { productReturnPath } from "@/lib/noro-data/trial-onboarding";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
import { LAUNCH_OFFERS } from "@/lib/noro-data/launch-offers";

import { aiAssistedSequenceDraft, PIPELINE_COLUMNS, type CampaignRecord, type SequenceStep } from "@/lib/noro-data/gtm";
import { publicLiveEndpoints } from "@/lib/noro-data/catalog";
import { AuthGate } from "./AuthGate";
import { FeedbackPrompt } from "./FeedbackPrompt";
import { NoroAi, type AiResult } from "./NoroAi";
import { IcpBuilder } from "./IcpBuilder";
import { CompanyProfile, type CompanyDetail } from "./CompanyProfile";
import { PlaygroundPanel } from "./PlaygroundPanel";
import { useNoroSession } from "./session";
import { DataPanel, EmptyState } from "./ds";
import { OperatingBrief } from "./OperatingBrief";
import { LaunchOffer } from "./LaunchOffer";
import { ProductTabs } from "./ProductTabs";
import { brandCopy, ConfidenceMeter, EmptyPanel, Kpi, N0roMark, PageHeader, ProductIcon } from "@/components/n0ro/brand";
import { PRODUCT_NAV } from "@/lib/noro-data/product-nav";
import { ArrowRight, ArrowUpRight, Building2, Check, CodeXml, RotateCcw, Store, Telescope } from "lucide-react";
import { NdButton, NdCode, NdInput } from "./ui";

function tabOf(product: NoroProductId, raw: string | null) {
  const v = (raw ?? "").toLowerCase();
  if (product === "api") {
    if (["playground", "explorer"].includes(v)) return "playground";
    if (["catalog", "keys", "usage", "billing"].includes(v)) return v;
    return "overview";
  }
  if (product === "leads") {
    if (["people", "companies", "lists", "campaigns", "inbox", "pipeline", "billing", "usage"].includes(v)) return v;
    if (v === "ask") return "discover";
    return "discover";
  }
  if (["companies", "signals", "changes", "trends", "watchlists", "history", "billing", "usage"].includes(v)) {
    return v === "history" ? "changes" : v;
  }
  return "research";
}

export function ProductWorkspace({ product }: { product: NoroProductId }) {
  const tab = tabOf(product, useSearchParams().get("tab"));
  const head = { ...PRODUCT_HEAD[product], ...TAB_HEAD[product]?.[tab] };
  return (
    <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        product={product === "api" ? undefined : product}
        eyebrow={head.eyebrow}
        title={head.title}
        description={head.description}
      />
      <ProductTabs />
      <LaunchOffer product={product} />
      <OperatingBrief product={product} />
      <AuthGate product={product}>
        <WorkspaceInner product={product} />
      </AuthGate>
    </main>
  );
}

const PRODUCT_HEAD: Record<NoroProductId, { eyebrow: string; title: string; description: string }> = {
  leads: {
    eyebrow: "Leads · B2B prospecting",
    title: "Find companies that fit your ICP",
    description: "Describe your ideal customer or build a saved ICP. Every match explains why it qualified, with sources and last-checked date. Company qualification only — contacts and outreach stay gated.",
  },
  intelligence: {
    eyebrow: "Intelligence · Signals & research",
    title: "Research with the evidence attached",
    description: "Ask about companies in the stored graph. Review the answer, the supporting records and the gaps before you decide. Coverage and freshness vary by source.",
  },
  api: {
    eyebrow: "Platform · Developer API",
    title: "N0RO API",
    description: "Company endpoints with provenance on every response. Issue a key, test in the playground and watch usage per call.",
  },
};

/** Sub-pages get their own heading, so the title always names the screen the breadcrumb shows. */
const TAB_HEAD: Partial<Record<NoroProductId, Record<string, { title: string; description: string }>>> = {
  intelligence: {
    companies: { title: "Company profile", description: "One company from the stored graph: identity, timeline, signals and the sources behind them." },
    signals: { title: "Signals", description: "Derived company signals, each tied to stored evidence." },
    changes: { title: "Changes", description: "Change events detected between stored snapshots of the same company." },
    trends: { title: "Trends", description: "Movements across the stored graph, compared period over period." },
    watchlists: { title: "Watchlists", description: "Companies you follow. Add one from any Research answer or company profile." },
  },
  leads: {
    companies: { title: "Company profile", description: "The company you opened from Discover, with the evidence behind each field." },
    lists: { title: "Saved lists", description: "Companies you saved from Discover, grouped into lists." },
    pipeline: { title: "Pipeline", description: "Saved companies grouped by stage. Open any card to see its profile." },
  },
  api: {
    keys: { title: "API keys", description: "Issue and revoke keys. A new key is shown once." },
    usage: { title: "Usage", description: "Every playground and API call, with its status, credits and cache result." },
    playground: { title: "Playground", description: "Run live endpoints against the stored graph and inspect the response." },
  },
};

/** Backend change kinds (WEBSITE_CHANGE) read as words (Website change). Display only. */
function humanizeKinds(text: string): string {
  return text.replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b|\b[A-Z]{4,}\b/g, (m) => {
    const w = m.replaceAll("_", " ").toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1);
  });
}

function WorkspaceInner({ product }: { product: NoroProductId }) {
  const spec = PRODUCT_ROUTE_MAP[product];
  const { snap, post } = useNoroSession();
  const searchParams = useSearchParams();
  const router = useRouter();
  const tab = tabOf(product, searchParams.get("tab"));
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState<CompanyDetail | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [pipeline, setPipeline] = useState<Array<{ id: string; companyId: string; name: string; column: string }>>([]);
  const [inbox, setInbox] = useState<Array<{ id: string; companyName: string; snippet: string; at: string }>>([]);
  const [sender, setSender] = useState<{
    senderConnected: boolean;
    code: string;
    note: string;
    provider: string | null;
  } | null>(null);
  const [activeCampaign, setActiveCampaign] = useState<CampaignRecord | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [acted, setActed] = useState(false);

  // Intelligence company page is URL-driven (?tab=companies&id=…) so it survives reloads and can be shared.
  const companyId = product === "intelligence" && tab === "companies" ? searchParams.get("id") : null;
  const [companyAttempt, setCompanyAttempt] = useState(0);
  const companyKey = companyId ? `${companyId}|${companyAttempt}` : null;
  const [companyResult, setCompanyResult] = useState<{ key: string; data?: CompanyDetail; notFound?: boolean; message?: string } | null>(null);
  useEffect(() => {
    if (!companyId || !companyKey) return;
    let alive = true;
    post({ action: "company_detail", entityId: companyId })
      .then((json) => {
        if (!alive) return;
        if (json.ok && json.result) setCompanyResult({ key: companyKey, data: json.result as CompanyDetail });
        else setCompanyResult({ key: companyKey, notFound: json.status === 404, message: typeof json.error === "string" ? json.error : undefined });
      })
      .catch(() => { if (alive) setCompanyResult({ key: companyKey, message: "The request did not complete." }); });
    return () => { alive = false; };
  }, [companyId, companyKey, post]);
  const companyState: IntelCompanyState = !companyId
    ? { status: "empty" }
    : companyResult?.key !== companyKey
      ? { status: "loading" }
      : companyResult.data
        ? { status: "ready", company: companyResult.data }
        : { status: "error", notFound: Boolean(companyResult.notFound), message: companyResult.message };

  useEffect(() => {
    if (product !== "leads") return;
    void post({ action: "gtm_list" }).then((json) => {
      const result = json.result as {
        campaigns?: CampaignRecord[];
        pipeline?: typeof pipeline;
        inbox?: typeof inbox;
        senderConnected?: boolean;
        sender?: { senderConnected: boolean; code: string; note: string; provider: string | null };
        note?: string;
      } | undefined;
      if (result?.campaigns) setCampaigns(result.campaigns);
      if (result?.pipeline) setPipeline(result.pipeline);
      if (result?.inbox) setInbox(result.inbox);
      if (result?.sender) setSender(result.sender);
      else if (result) {
        setSender({
          senderConnected: Boolean(result.senderConnected),
          code: result.senderConnected ? "ok" : "SENDER_CONFIGURATION_REQUIRED",
          note: result.note ?? "",
          provider: null,
        });
      }
    });
  }, [product, post]);

  async function ask(q: string): Promise<AiResult | null> {
    setBusy(true);
    setError(null);
    const json = await post({ action: "ask", q, product, refine: false });
    setBusy(false);
    if (!json.ok) {
      setError({ message: String(json.error ?? "Ask failed"), code: typeof json.code === "string" ? json.code : undefined });
      return null;
    }
    setActed(true);
    void fetch("/api/noro-data/launch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "event",
        kind: "first_action",
        product,
        accountRef: snap?.account.email ?? null,
      }),
    }).catch(() => undefined);
    return (json.result as AiResult) ?? null;
  }

  async function openCompany(id: string) {
    const json = await post({ action: "company_detail", entityId: id });
    if (json.ok && json.result) setProfile(json.result as CompanyDetail);
  }

  async function saveHit(id: string, name: string) {
    let listId = snap?.lists?.[0]?.id;
    if (!listId) {
      const created = await post({ action: "save_list", name: "Leads", product: "leads" });
      const lists = Array.isArray(created.lists) ? (created.lists as Array<{ id?: string }>) : [];
      listId = lists[0]?.id;
    }
    if (!listId) return;
    await post({ action: "save_list_item", listId, kind: "company", entityId: id, payload: { name } });
    await post({ action: "pipeline_upsert", companyId: id, name, column: "discovered" });
  }

  const key = snap?.keys.find((k) => !k.revokedAt);
  const sample = key?.plaintextOnce ?? "noro_YOUR_KEY";
  const endpoints = useMemo(() => publicLiveEndpoints(), []);

  async function createCampaignFrom(name: string) {
    const json = await post({ action: "gtm_create", name });
    const campaign = (json.result as { campaign?: CampaignRecord } | undefined)?.campaign;
    if (campaign) {
      setCampaigns((c) => [campaign, ...c]);
      setActiveCampaign(campaign);
      router.push("/data/leads?tab=campaigns");
    }
  }

  return (
    <>
      {snap?.launchUsage?.[product] && snap.launchUsage[product].limit > 0 ? <UsageStrip usage={snap.launchUsage[product]} /> : null}
      {error ? (
        <p className="n-notice n-notice--error mb-5" role="alert">
          {error.message}
          {error.code === "plan_limit" ? (
            <>
              {" "}
              <Link className="n-link font-medium" href={`/data/billing?product=${product}#${product}`}>
                Start the trial or manage billing
              </Link>
            </>
          ) : null}
        </p>
      ) : null}

      {product === "api" && tab === "overview" ? (
        <ApiQuickstart sample={sample} onAsk={ask} busy={busy} onApi={(hit) => router.push(`/data/api?tab=playground&q=${encodeURIComponent(hit.domain ?? hit.name)}`)} />
      ) : null}

      {product === "api" && tab === "playground" ? (
        <PlaygroundPanel
          capabilities={endpoints}
          busy={busy}
          onRun={async ({ category, endpointAction, input }) => {
            const json = await post({ action: "playground", category, endpointAction, input });
            return { result: (json.result as Record<string, unknown>) ?? json };
          }}
        />
      ) : null}

      {product === "api" && tab === "catalog" ? (
        <DataPanel title="Endpoint catalog" kicker="Live">
          <ul className="space-y-2 text-[13px] text-[var(--fg-2)]">
            {endpoints.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2 border-b border-white/[0.04] py-2">
                <span className="font-mono text-[12px]">/api/v1/noro-data/{c.category}/{c.action}</span>
                <span className="text-[var(--fg-4)]">{c.credits} credits</span>
              </li>
            ))}
          </ul>
        </DataPanel>
      ) : null}

      {product === "api" && tab === "keys" ? <KeysPanel /> : null}
      {tab === "usage" ? <UsagePanel /> : null}
      {tab === "billing" ? <BillingBoard /> : null}

      {product === "leads" && tab === "discover" ? (
        <div className="grid items-start gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="n-panel order-2 p-5 xl:sticky xl:top-[72px] xl:order-1">
            <IcpBuilder />
          </aside>
          <div className="order-1 min-w-0 space-y-6 xl:order-2">
            <NoroAi
              product="leads"
              busy={busy}
              onAsk={ask}
              onOpen={(hit) => void openCompany(hit.id)}
              onSave={(hit) => void saveHit(hit.id, hit.name)}
            />
            <Link href="/data/leads/shopify" className="n-card n-card--interactive flex items-center gap-4 p-4">
              <span className="n-product-icon n-product-icon--lg" style={{ ["--accent" as string]: "#C77DFF" }}><Store strokeWidth={1.8} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">Shopify storefront discovery</span>
                <span className="block text-[13px] text-[var(--fg-3)]">Prospect commerce brands from source-backed public storefront observations.</span>
              </span>
              <ArrowRight className="h-4 w-4 text-[var(--fg-3)]" />
            </Link>
          </div>
        </div>
      ) : null}

      {product === "leads" && tab === "people" ? (
        <EmptyState title="Contacts are not included" body="N0RO Leads qualifies companies from stored evidence. People and paid enrichment are not part of this workspace." />
      ) : null}

      {product === "leads" && tab === "companies" ? (
        profile ? (
          <CompanyProfile company={profile} />
        ) : (
          <EmptyState title="Open a company from Discover" body="Company profiles read the same canonical graph as Intelligence and the API." actions={[{ href: "/data/leads", label: "Go to Discover", primary: true }]} />
        )
      ) : null}

      {product === "leads" && tab === "lists" ? <ListsPanel /> : null}

      {product === "leads" && tab === "campaigns" ? (
        <CampaignsPanel
          campaigns={campaigns}
          lists={snap?.lists ?? []}
          active={activeCampaign}
          sender={sender}
          onCreate={() => void createCampaignFrom("New campaign")}
          onSelect={setActiveCampaign}
          onChange={(next) => {
            setActiveCampaign(next);
            void post({
              action: "gtm_update",
              campaignId: next.id,
              name: next.name,
              listId: next.listId,
              steps: next.steps,
            });
          }}
          onConnect={async () => {
            const json = await post({ action: "sender_verify" });
            const result = json.result as typeof sender;
            if (result) setSender(result);
            return json;
          }}
          onSchedule={async (campaignId) => post({ action: "gtm_schedule", campaignId })}
          onSend={async (campaignId) => post({ action: "gtm_send", campaignId })}
        />
      ) : null}

      {product === "leads" && tab === "inbox" ? (
        inbox.length ? (
          <ul className="space-y-2">
            {inbox.map((thread) => (
              <li key={thread.id} className="n-card p-4">
                <p className="text-[14px] font-semibold">{thread.companyName}</p>
                <p className="mt-1 text-[13px] text-[var(--fg-3)]">{thread.snippet}</p>
                <p className="n-mono mt-2 text-[12px] text-[var(--fg-4)]">{thread.at.slice(0, 19)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Inbox is empty"
            body={
              sender?.code === "SENDER_CONFIGURATION_REQUIRED"
                ? "SENDER_CONFIGURATION_REQUIRED. Replies appear when a connected sender receives mail. No mailbox is configured, so nothing is invented here."
                : "Reply tracking requires a configured inbound path and correlated, verified reply events."
            }
          />
        )
      ) : null}

      {product === "leads" && tab === "pipeline" ? (
        <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-5">
          {PIPELINE_COLUMNS.map((col) => {
            const cards = pipeline.filter((c) => c.column === col.id);
            return (
              <div key={col.id} className="min-w-[200px] rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] p-3">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[13px] font-semibold">{col.label}</p>
                  <span className="n-mono rounded-lg bg-white/5 px-1.5 text-[12px] text-[var(--fg-3)]">{cards.length}</span>
                </div>
                <div className="mt-3 min-h-[120px] space-y-2">
                  {cards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      className="flex w-full items-center gap-2 rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] px-3 py-2.5 text-left text-[13px] font-medium transition-colors hover:border-[var(--line-3)]"
                      onClick={() => void openCompany(card.companyId)}
                    >
                      <Building2 className="h-3.5 w-3.5 flex-none text-[var(--fg-3)]" />
                      <span className="truncate">{card.name}</span>
                    </button>
                  ))}
                  {cards.length === 0 ? <p className="rounded-xl border border-dashed border-[var(--line-1)] px-3 py-6 text-center text-[12px] text-[var(--fg-4)]">No companies</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {product === "intelligence" && (tab === "research" || tab === "overview") ? (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-6">
            <NoroAi
              product="intelligence"
              initialQuery={searchParams.get("q") ?? undefined}
              busy={busy}
              onAsk={ask}
              onOpen={(hit) => router.push(`/data/intelligence?tab=companies&id=${encodeURIComponent(hit.id)}`)}
              onWatch={(hit) => void post({ action: "intel", resource: "watchlists", method: "POST", input: { name: hit.name, entityId: hit.id } })}
            />
          </div>
          <IntelExplore />
        </div>
      ) : null}

      {product === "intelligence" && tab === "companies" ? (
        <IntelCompanyPage
          state={companyState}
          onRetry={() => setCompanyAttempt((n) => n + 1)}
          onWatch={(c) => post({ action: "intel", resource: "watchlists", method: "POST", input: { name: c.name, entityId: c.id } })}
        />
      ) : null}

      {["signals", "changes", "trends", "watchlists"].includes(tab) && product === "intelligence" ? (
        <IntelResource key={tab} tab={tab} />
      ) : null}

      {profile && product !== "intelligence" && tab !== "companies" ? (
        <div className="mt-6">
          <CompanyProfile company={profile} />
        </div>
      ) : null}

      <p className="n-small mt-12 border-t border-[var(--line-1)] pt-5">{spec.value}</p>
      <FeedbackPrompt product={product} ready={acted} />
    </>
  );
}

function UsageStrip({ usage }: { usage: { used: number; limit: number; remaining: number; period: string; unit: string } }) {
  const pct = usage.limit > 0 ? Math.min(100, (usage.used / usage.limit) * 100) : 0;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] px-4 py-3">
      <span className="n-mono text-[12px] uppercase tracking-[0.12em] text-[var(--fg-3)]">
        {usage.period === "month" ? "Billing month" : usage.period === "trial" ? "Trial" : "Locked"} · {usage.unit}
      </span>
      <span className="n-meter w-40 flex-none"><span style={{ width: `${pct}%` }} /></span>
      <span className="n-mono text-[12px] tabular-nums text-[var(--fg-2)]">
        {usage.used.toLocaleString("en-US")} used / {usage.limit.toLocaleString("en-US")} · {usage.remaining.toLocaleString("en-US")} remaining
      </span>
      <span className="text-[12px] text-[var(--fg-4)]">{usage.period === "month" ? "Paid billing period" : "Card-required trial"}</span>
    </div>
  );
}

function IntelExplore() {
  const items = [
    { tab: "signals", label: "Signals", body: "Derived company signals with the evidence behind them." },
    { tab: "changes", label: "Changes", body: "Stored change events between snapshots." },
    { tab: "trends", label: "Trends", body: "Movements across the stored graph." },
    { tab: "watchlists", label: "Watchlists", body: "Companies you follow for new evidence." },
  ];
  return (
    <aside className="space-y-3 xl:sticky xl:top-[72px]">
      <div className="n-panel p-4">
        <p className="n-eyebrow">Explore the graph</p>
        <div className="mt-3 grid gap-1.5">
          {items.map((it) => (
            <Link key={it.tab} href={`/data/intelligence?tab=${it.tab}`} className="group rounded-xl border border-transparent px-3 py-2.5 transition-colors hover:border-[var(--line-1)] hover:bg-white/[0.03]">
              <span className="flex items-center justify-between text-[14px] font-medium">
                {it.label}
                <ArrowRight className="h-3.5 w-3.5 text-[var(--fg-4)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--fg-2)]" />
              </span>
              <span className="mt-0.5 block text-[12px] leading-snug text-[var(--fg-3)]">{it.body}</span>
            </Link>
          ))}
        </div>
      </div>
      <div className="n-panel p-4">
        <p className="n-eyebrow">How answers are built</p>
        <ol className="mt-3 space-y-2.5 text-[13px] text-[var(--fg-2)]">
          <li className="flex gap-2.5"><span className="n-mono text-[12px] text-[#2BD982]">01</span> Stored evidence answers first — never AI-written.</li>
          <li className="flex gap-2.5"><span className="n-mono text-[12px] text-[#9A82FF]">02</span> Optional AI analysis must cite evidence IDs.</li>
          <li className="flex gap-2.5"><span className="n-mono text-[12px] text-[#F5B942]">03</span> Gaps and uncertainty are shown, not hidden.</li>
        </ol>
      </div>
    </aside>
  );
}

function ApiQuickstart({
  sample,
  onAsk,
  busy,
  onApi,
}: {
  sample: string;
  onAsk: (q: string) => Promise<AiResult | null>;
  busy?: boolean;
  onApi: (hit: { id: string; name: string; domain: string | null }) => void;
}) {
  const curl = `curl -sS https://n0ro.com/api/v1/noro-data/companies/search \\\n  -H "Authorization: Bearer ${sample}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"q":"Microsoft","storeOnly":true,"limit":5}'`;
  const steps = [
    { n: "01", t: "Issue a key", b: "The secret is shown once. Keep it server-side." },
    { n: "02", t: "Call an endpoint", b: "Company search, profiles and signals — the same graph as the products." },
    { n: "03", t: "Inspect provenance", b: "Every response carries source attribution and observation dates." },
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="n-frame overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--line-1)] px-4 py-3">
            <span className="n-mono text-[12px] text-[var(--fg-3)]">POST /api/v1/noro-data/companies/search</span>
            <span className="n-chip n-chip--mono !h-5">live endpoint</span>
          </div>
          <pre className="n-code !rounded-none !border-0 !bg-transparent">{curl}</pre>
        </div>
        <div className="n-panel p-5">
          <ol className="space-y-5">
            {steps.map((s) => (
              <li key={s.n} className="flex gap-3">
                <span className="n-mono text-[12px] text-[#2E7FFF]">{s.n}</span>
                <span>
                  <span className="block text-[14px] font-semibold">{s.t}</span>
                  <span className="mt-0.5 block text-[13px] text-[var(--fg-3)]">{s.b}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/data/docs" className="n-btn n-btn--secondary n-btn--sm">Open docs</Link>
            <Link href="/data/api?tab=playground" className="n-btn n-btn--secondary n-btn--sm">Playground</Link>
            <Link href="/data/api?tab=keys" className="n-btn n-btn--ghost n-btn--sm">Keys</Link>
          </div>
        </div>
      </div>
      <DataPanel title="Your API key" kicker="Keep secret">
        <NdCode>{sample}</NdCode>
        {sample === "noro_YOUR_KEY" ? <p className="n-small mt-2">Issue a key in Keys. The plaintext secret is shown once.</p> : null}
      </DataPanel>
      <div className="n-panel p-5">
        <p className="n-eyebrow mb-4">Describe a request</p>
        <NoroAi product="api" busy={busy} onAsk={onAsk} onApi={onApi} />
      </div>
    </div>
  );
}

function KeysPanel() {
  const { snap, post } = useNoroSession();
  const keys = snap?.keys ?? [];
  return (
    <DataPanel
      title="API keys"
      kicker="noro_"
      action={
        <NdButton variant="secondary" className="!min-h-0 h-8 px-3 text-[13px]" onClick={() => void post({ action: "issue_key", name: "workspace" })}>
          Issue key
        </NdButton>
      }
    >
      {keys.length ? (
        <div className="n-table-wrap">
          <table className="n-table">
            <thead>
              <tr><th>Key</th><th>Name</th><th>Created</th><th>Last used</th><th>Status</th></tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <td className="n-mono n-cell-strong whitespace-nowrap text-[12px]">{k.plaintextOnce ?? `${k.prefix}…`}</td>
                  <td>{k.name}</td>
                  <td className="n-mono whitespace-nowrap text-[12px]">{k.createdAt.slice(0, 10)}</td>
                  <td className="n-mono whitespace-nowrap text-[12px]">{k.lastUsedAt ? k.lastUsedAt.slice(0, 10) : "Never"}</td>
                  <td>{k.revokedAt ? <span className="n-status n-status--missing">Revoked</span> : <span className="n-status n-status--official">Active</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyPanel title="No keys yet" body="Issue a key to call the API. The plaintext secret is shown once." />
      )}
    </DataPanel>
  );
}

function UsagePanel() {
  const { snap } = useNoroSession();
  const rows = snap?.usage ?? [];
  if (!rows.length) {
    return <EmptyState title="No usage yet" body="Playground and API calls appear here after they succeed or fail. Nothing is padded." />;
  }
  const credits = rows.reduce((sum, u) => sum + (u.credits || 0), 0);
  const ok = rows.filter((u) => /^(ok|2\d\d|success)/i.test(String(u.status))).length;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Events" value={rows.length.toLocaleString("en-US")} hint="Most recent first" />
        <Kpi label="Credits used" value={credits.toLocaleString("en-US")} hint="Across listed events" />
        <Kpi label="Succeeded" value={ok.toLocaleString("en-US")} hint={`${rows.length - ok} other statuses`} />
      </div>
      <div className="n-table-wrap">
        <table className="n-table">
          <thead>
            <tr><th>Time</th><th>Endpoint</th><th>Status</th><th>Credits</th><th>Cache</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 40).map((u) => (
              <tr key={u.id}>
                <td className="n-mono text-[12px]">{u.createdAt.slice(0, 19).replace("T", " ")}</td>
                <td className="n-mono n-cell-strong text-[12px]">{u.endpoint}</td>
                <td className="n-mono text-[12px]">{u.status}{u.errorCode ? ` · ${u.errorCode}` : ""}</td>
                <td className="n-mono text-[12px]">{u.credits}</td>
                <td className="n-mono text-[12px]">{u.cacheHit ? "hit" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ListsPanel() {
  const { snap, post } = useNoroSession();
  const [name, setName] = useState("ICP");
  const lists = snap?.lists ?? [];
  return (
    <div className="space-y-5">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void post({ action: "save_list", name, product: "leads" });
        }}
      >
        <label className="n-label min-w-[220px] flex-1 sm:max-w-xs">
          New list
          <input className="n-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="List name" />
        </label>
        <button type="submit" className="n-btn n-btn--secondary">Create list</button>
      </form>
      {lists.length === 0 ? (
        <EmptyState title="No lists yet" body="Save companies from Discover. Lists are stored on your account, not in a second database." actions={[{ href: "/data/leads", label: "Go to Discover", primary: true }]} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lists.map((list) => (
            <DataPanel key={list.id} title={list.name} kicker={`${list.items.length} records`}>
              {list.items.length ? (
                <ul className="divide-y divide-[var(--line-1)]">
                  {list.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-2.5 py-2 text-[13px]">
                      <Building2 className="h-3.5 w-3.5 flex-none text-[var(--fg-4)]" />
                      <span className="truncate">{String(item.payload.name ?? item.entityId)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="n-small">Empty list.</p>
              )}
            </DataPanel>
          ))}
        </div>
      )}
    </div>
  );
}

function CampaignsPanel({
  campaigns,
  lists,
  active,
  sender,
  onCreate,
  onSelect,
  onChange,
  onConnect,
  onSchedule,
  onSend,
}: {
  campaigns: CampaignRecord[];
  lists: Array<{ id: string; name: string }>;
  active: CampaignRecord | null;
  sender: { senderConnected: boolean; code: string; note: string; provider: string | null } | null;
  onCreate: () => void;
  onSelect: (c: CampaignRecord) => void;
  onChange: (c: CampaignRecord) => void;
  onConnect: () => Promise<unknown>;
  onSchedule: (campaignId: string) => Promise<{ ok?: boolean; error?: unknown; code?: unknown }>;
  onSend: (campaignId: string) => Promise<{ ok?: boolean; error?: unknown; code?: unknown }>;
}) {
  const [actionNote, setActionNote] = useState<string | null>(null);
  return (
    <div className="grid gap-4 lg:grid-cols-[0.4fr_1fr]">
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-white">Campaigns</h2>
          <NdButton variant="secondary" onClick={onCreate}>
            New
          </NdButton>
        </div>
        <p className="mt-2 text-[12px] text-[var(--fg-4)]">
          {sender?.senderConnected
            ? `Sender ${sender.provider ?? "connected"}`
            : "SENDER_CONFIGURATION_REQUIRED"}
        </p>
        <ul className="mt-3 space-y-2">
          {campaigns.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c)}
                className="w-full rounded-lg border border-white/[0.08] px-3 py-2 text-left text-[13px] text-white"
              >
                {c.name}
                <span className="mt-1 block text-[12px] uppercase tracking-[0.12em] text-[var(--fg-4)]">
                  {c.status}
                  {c.senderConnected ? "" : " · sender not connected"}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {campaigns.length === 0 ? (
          <p className="mt-4 text-[13px] text-[var(--fg-4)]">
            Create a campaign from Discover or here. Lifecycle: DRAFT · READY · SCHEDULED · SENT · FAILED · REPLIED.
          </p>
        ) : null}
      </div>
      {active ? (
        <SequenceEditor
          campaign={active}
          lists={lists}
          sender={sender}
          actionNote={actionNote}
          onChange={onChange}
          onConnect={async () => {
            await onConnect();
            setActionNote(sender?.note ?? "Sender verification completed.");
          }}
          onSchedule={async () => {
            const json = await onSchedule(active.id);
            setActionNote(json.ok ? "Scheduled." : String(json.error ?? json.code ?? "SENDER_CONFIGURATION_REQUIRED"));
          }}
          onSend={async () => {
            const json = await onSend(active.id);
            setActionNote(json.ok ? "Sent." : String(json.error ?? json.code ?? "SENDER_CONFIGURATION_REQUIRED"));
          }}
        />
      ) : (
        <EmptyState title="Select a campaign" body="Sequence: Email → Wait → Follow-up. Merge variables {{company}} and {{first_name}} are allowed. No live send without a sender." />
      )}
    </div>
  );
}

function SequenceEditor({
  campaign,
  lists,
  actionNote,
  onChange,
  onConnect,
}: {
  campaign: CampaignRecord;
  lists: Array<{ id: string; name: string }>;
  sender: { senderConnected: boolean; code: string; note: string; provider: string | null } | null;
  actionNote: string | null;
  onChange: (c: CampaignRecord) => void;
  onConnect: () => void;
  onSchedule: () => void;
  onSend: () => void;
}) {
  function patchStep(i: number, patch: Partial<SequenceStep>) {
    const steps = campaign.steps.map((s, idx) => (idx === i ? { ...s, ...patch } : s));
    onChange({ ...campaign, steps });
  }
  return (
    <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0e1118] p-4">
      <NdInput value={campaign.name} onChange={(e) => onChange({ ...campaign, name: e.target.value })} />
      <label className="block text-[12px] text-[var(--fg-3)]">
        N0RO list
        <select
          className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[13px] text-white"
          value={campaign.listId ?? ""}
          onChange={(e) => onChange({ ...campaign, listId: e.target.value || null })}
        >
          <option value="">Select a saved list</option>
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-[12px] text-[var(--fg-3)]">
        Status {campaign.status} · timezone {campaign.timezone} · window {campaign.sendWindow} · stop-on-reply.{" "}
        {campaign.note}
      </p>
      {campaign.steps.map((step, i) => (
        <div key={step.id} className="rounded-xl border border-white/[0.06] p-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--fg-3)]">
            {step.type === "wait" ? `Wait ${step.waitHours}h` : `Email ${i + 1}`}
          </p>
          {step.type === "wait" ? (
            <NdInput
              className="mt-2"
              type="number"
              value={step.waitHours}
              onChange={(e) => patchStep(i, { waitHours: Number(e.target.value) || 0 })}
            />
          ) : (
            <>
              <NdInput
                className="mt-2"
                placeholder="Subject"
                value={step.subject}
                onChange={(e) => patchStep(i, { subject: e.target.value })}
              />
              <textarea
                className="mt-2 min-h-[96px] w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[13px] text-white"
                placeholder="Body. {{company}} {{first_name}}"
                value={step.body}
                onChange={(e) => patchStep(i, { body: e.target.value })}
              />
            </>
          )}
        </div>
      ))}
      <OutreachPanel key={campaign.id} campaignId={campaign.id} />
      {actionNote ? <p className="text-[12px] text-amber-200">{actionNote}</p> : null}
      <div className="flex flex-wrap gap-2">
        <NdButton variant="secondary" onClick={onConnect}>
          Connect sender
        </NdButton>
        <NdButton
          variant="secondary"
          onClick={() => onChange({ ...campaign, steps: aiAssistedSequenceDraft(campaign.name) })}
        >
          Insert starter template
        </NdButton>
        <span className="self-center text-[12px] text-[var(--fg-4)]">Fixed template with merge variables, not AI-generated. Evidence-backed drafts come from approved ICP research.</span>

      </div>
    </div>
  );
}

type IntelCompanyState =
  | { status: "empty" }
  | { status: "loading" }
  | { status: "error"; notFound: boolean; message?: string }
  | { status: "ready"; company: CompanyDetail };

function IntelCompanyPage({ state, onRetry, onWatch }: { state: IntelCompanyState; onRetry: () => void; onWatch: (c: CompanyDetail) => Promise<Record<string, unknown>> }) {
  if (state.status === "empty") {
    return (
      <EmptyPanel
        icon={<Building2 className="h-4 w-4" />}
        title="No company open"
        body="Ask a question in Research, then open a company from the answer. Its identity, timeline, signals and sources load here from stored snapshots."
        action={<Link href="/data/intelligence" className="n-btn n-btn--light n-btn--sm">Go to Research</Link>}
      />
    );
  }
  if (state.status === "loading") {
    return (
      <div role="status" aria-label="Loading company" className="space-y-6">
        <div className="n-panel">
          <div className="flex items-start gap-4 p-6">
            <span className="n-skel h-12 w-12 flex-none" />
            <div className="flex-1 space-y-2.5"><span className="n-skel block h-6 w-64 max-w-full" /><span className="n-skel block h-4 w-80 max-w-full" /></div>
          </div>
          <div className="grid grid-cols-3 border-t border-[var(--line-1)]">{[0, 1, 2].map((i) => <div key={i} className="space-y-2 p-4"><span className="n-skel block h-3 w-20" /><span className="n-skel block h-5 w-16" /></div>)}</div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">{[0, 1].map((i) => <div key={i} className="n-panel space-y-3 p-5"><span className="n-skel block h-4 w-32" /><span className="n-skel block h-4 w-full" /><span className="n-skel block h-4 w-4/5" /></div>)}</div>
          <div className="n-panel space-y-3 p-5"><span className="n-skel block h-4 w-24" /><span className="n-skel block h-4 w-full" /><span className="n-skel block h-4 w-2/3" /></div>
        </div>
        <span className="sr-only">Loading company…</span>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div role="alert" className="n-panel p-6">
        <p className="text-[16px] font-semibold">{state.notFound ? "Company not found" : "This company could not be loaded"}</p>
        <p className="mt-1.5 max-w-[65ch] text-[14px] text-[var(--fg-2)]">
          {state.notFound
            ? "No stored record matches this ID. It may have been merged into another company or removed from the graph."
            : `${state.message ?? "The request failed."} Nothing was changed. Try again, or go back to Research.`}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {state.notFound ? null : <button type="button" onClick={onRetry} className="n-btn n-btn--light n-btn--sm"><RotateCcw className="h-3.5 w-3.5" /> Try again</button>}
          <Link href="/data/intelligence" className={`n-btn n-btn--sm ${state.notFound ? "n-btn--light" : "n-btn--secondary"}`}>Back to Research</Link>
        </div>
      </div>
    );
  }
  return <IntelCompany company={state.company} onWatch={onWatch} />;
}

function IntelCompany({ company, onWatch }: { company: CompanyDetail; onWatch: (c: CompanyDetail) => Promise<Record<string, unknown>> }) {
  const [watch, setWatch] = useState<"idle" | "saving" | "done" | "error">("idle");
  const changes = company.changes ?? [];
  const signals = company.signals ?? [];
  const sources = company.sources ?? [];
  const topics = company.topics ?? [];
  const identifiers = Object.entries(company.identifiers ?? {}).filter(([, v]) => Boolean(v));
  const website = company.website ?? (company.domain ? `https://${company.domain}` : null);
  const meta = [company.country, company.industry, company.companyClass].filter(Boolean) as string[];
  const sourceCount = company.sourceCount ?? sources.length;

  async function watchCompany() {
    setWatch("saving");
    try {
      const json = await onWatch(company);
      setWatch(json.ok ? "done" : "error");
    } catch {
      setWatch("error");
    }
  }

  return (
    <div className="space-y-6">
      <section className="n-panel" aria-labelledby="intel-company-name">
        <div className="flex flex-wrap items-start gap-4 p-5 sm:p-6">
          <span aria-hidden className="grid h-12 w-12 flex-none place-items-center rounded-[var(--r-lg)] border border-[var(--line-2)] bg-[var(--ink-3)] text-[16px] font-semibold uppercase text-[var(--fg-1)]">
            {company.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "—"}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="intel-company-name" className="text-[24px] font-semibold leading-tight tracking-[-0.025em]">{company.name}</h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--fg-2)]">
              {website ? <a href={website} target="_blank" rel="noreferrer" className="n-link inline-flex items-center gap-1">{company.domain ?? website.replace(/^https?:\/\//, "")}<ArrowUpRight className="h-3 w-3" /></a> : null}
              {meta.map((m) => <span key={m}>{m}</span>)}
              {!website && !meta.length ? <span className="text-[var(--fg-3)]">Identity fields are sparse on this record.</span> : null}
            </p>
            <p className="n-mono mt-1 truncate text-[12px] text-[var(--fg-3)]">ID {company.id}</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <button type="button" onClick={() => void watchCompany()} disabled={watch === "saving" || watch === "done"} className="n-btn n-btn--light n-btn--sm flex-1 sm:flex-none">
              {watch === "done" ? <><Check className="h-3.5 w-3.5" /> Watching</> : watch === "saving" ? "Adding…" : "Watch company"}
            </button>
            <Link href={`/verify?company=${encodeURIComponent(company.name)}`} className="n-btn n-btn--secondary n-btn--sm flex-1 sm:flex-none">Verify in registry</Link>
          </div>
          {watch === "error" ? <p role="alert" className="w-full text-[12px] text-[#ffb3c1]">Could not add to watchlists. Try again.</p> : null}
        </div>
        <dl className="grid grid-cols-3 border-t border-[var(--line-1)]">
          <div className="min-w-0 border-r border-[var(--line-1)] p-4">
            <dt className="n-kpi__label">Confidence</dt>
            <dd className="mt-2"><ConfidenceMeter value={company.confidence} /></dd>
          </div>
          <div className="min-w-0 border-r border-[var(--line-1)] p-4">
            <dt className="n-kpi__label">Sources</dt>
            <dd className="mt-1.5 text-[20px] font-semibold tabular-nums">{sourceCount}</dd>
          </div>
          <div className="min-w-0 p-4">
            <dt className="n-kpi__label">Last verified</dt>
            <dd className="n-mono mt-2 text-[13px] tabular-nums text-[var(--fg-1)]">{company.lastVerifiedAt ? company.lastVerifiedAt.slice(0, 10) : "Not recorded"}</dd>
          </div>
        </dl>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <section className="n-panel">
            <header className="n-panel__head"><h3 className="n-panel__title">Overview</h3></header>
            <div className="n-panel__body space-y-4">
              {company.description ? <p className="max-w-[72ch] text-[14px] leading-relaxed text-[var(--fg-2)]">{company.description}</p> : <p className="text-[13px] text-[var(--fg-3)]">No description is stored for this company.</p>}
              {topics.length ? (
                <div>
                  <p className="n-kpi__label">Topics</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">{topics.map((t) => <span key={t} className="n-chip">{t}</span>)}</div>
                </div>
              ) : null}
            </div>
          </section>

          <section className="n-panel">
            <header className="n-panel__head"><h3 className="n-panel__title">Timeline</h3><span className="n-mono text-[12px] tabular-nums text-[var(--fg-3)]">{changes.length} event{changes.length === 1 ? "" : "s"}</span></header>
            <div className="n-panel__body">
              {changes.length ? (
                <ol className="n-timeline" style={{ ["--accent" as string]: "var(--p-intel)" }}>
                  {changes.slice(0, 20).map((c) => (
                    <li key={c.id} className="n-timeline__item">
                      <span className="n-timeline__dot" />
                      <p className="n-mono text-[12px] tabular-nums text-[var(--fg-3)]">{c.at.slice(0, 10)}</p>
                      <p className="mt-0.5 text-[14px] font-medium">{humanizeKinds(c.title)}</p>
                      {c.detail ? <p className="text-[13px] text-[var(--fg-3)]">{c.detail}</p> : null}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-[13px] text-[var(--fg-3)]">No change events are stored yet. An event appears when two snapshots of this company differ.</p>
              )}
            </div>
          </section>

          <section className="n-panel">
            <header className="n-panel__head"><h3 className="n-panel__title">Identifiers</h3></header>
            {identifiers.length ? (
              <table className="n-table">
                <tbody>
                  {identifiers.map(([k, v]) => (
                    <tr key={k}><td className="w-40 text-[var(--fg-3)]">{k}</td><td className="n-mono text-[12px] text-[var(--fg-1)]">{v}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="n-panel__body text-[13px] text-[var(--fg-3)]">No registry identifiers are stored for this company. Use Verify to check official registries.</p>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-6">
          <section className="n-panel">
            <header className="n-panel__head"><h3 className="n-panel__title">Signals</h3><span className="n-mono text-[12px] tabular-nums text-[var(--fg-3)]">{signals.length}</span></header>
            {signals.length ? (
              <ul className="divide-y divide-[var(--line-1)]">
                {signals.map((sig) => (
                  <li key={sig.id} className="flex items-center justify-between gap-3 px-[18px] py-3 text-[13px]">
                    <span className="text-[var(--fg-1)] first-letter:uppercase">{sig.kind.replaceAll("_", " ").toLowerCase()}</span>
                    <span className="n-mono tabular-nums text-[var(--fg-2)]">{sig.value != null ? sig.value : "—"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="n-panel__body text-[13px] text-[var(--fg-3)]">No signals are derived for this company yet.</p>
            )}
          </section>
          <section className="n-panel">
            <header className="n-panel__head"><h3 className="n-panel__title">Evidence sources</h3><span className="n-mono text-[12px] tabular-nums text-[var(--fg-3)]">{sources.length}</span></header>
            {sources.length ? (
              <ul className="divide-y divide-[var(--line-1)]">
                {sources.map((src) => <li key={src} className="n-mono px-[18px] py-2.5 text-[12px] text-[var(--fg-2)]">{src}</li>)}
              </ul>
            ) : (
              <p className="n-panel__body text-[13px] text-[var(--fg-3)]">Source provenance is empty on this record.</p>
            )}
          </section>
          <nav aria-label="Continue in other products" className="grid gap-2">
            <Link href="/data/leads" className="n-btn n-btn--secondary n-btn--sm justify-between">Find similar companies in Leads <ArrowRight className="h-3.5 w-3.5" /></Link>
            <Link href="/data/intelligence?tab=signals" className="n-btn n-btn--ghost n-btn--sm justify-between">Browse all signals <ArrowRight className="h-3.5 w-3.5" /></Link>
            <Link href="/data/api?tab=playground" className="n-btn n-btn--ghost n-btn--sm justify-between">Query this company via API <CodeXml className="h-3.5 w-3.5" /></Link>
          </nav>
        </aside>
      </div>
    </div>
  );
}

const RESOURCE_COPY: Record<string, { title: string; body: string; empty: string }> = {
  signals: { title: "Signals", body: "Derived company signals, each tied to stored evidence.", empty: "No signals are stored for your workspace yet. Signals are derived when comparable evidence accumulates." },
  changes: { title: "Changes", body: "Change events detected between stored snapshots.", empty: "No change events yet. A change needs two snapshots of the same company that differ." },
  trends: { title: "Trends", body: "Movements across the stored graph.", empty: "No trends are available yet. Trends need enough history to compare periods." },
  watchlists: { title: "Watchlists", body: "Companies you follow. Add one from any Research answer with “Watch”.", empty: "No watchlists yet. Ask a question in Research, then press Watch on a company." },
};

function findRows(value: unknown, depth = 0): Array<Record<string, unknown>> | null {
  if (depth > 4 || value == null) return null;
  if (Array.isArray(value)) return value.filter((v) => v && typeof v === "object") as Array<Record<string, unknown>>;
  if (typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) {
      const found = findRows(v, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function cellText(v: unknown): string {
  if (v == null) return "—";
  if (typeof v === "string") return v.length > 120 ? `${v.slice(0, 117)}…` : v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.length ? `${v.length} item${v.length === 1 ? "" : "s"}` : "—";
  return "{…}";
}

function IntelResource({ tab }: { tab: string }) {
  const { post } = useNoroSession();
  const [state, setState] = useState<{ loading: boolean; raw: unknown; ok: boolean; message?: string }>({ loading: true, raw: null, ok: true });
  useEffect(() => {
    const resource = tab === "changes" ? "changes" : tab;
    void post({ action: "intel", resource, method: "GET" }).then((json) => {
      const result = (json.result ?? json) as Record<string, unknown>;
      const ok = Boolean(json.ok) && (result as { ok?: boolean }).ok !== false;
      setState({ loading: false, raw: result, ok, message: typeof (result as { message?: unknown }).message === "string" ? String((result as { message?: unknown }).message) : typeof json.error === "string" ? json.error : undefined });
    });
  }, [tab, post]);
  const copy = RESOURCE_COPY[tab] ?? { title: tab, body: "", empty: "Nothing stored yet." };
  const rows = state.raw ? findRows((state.raw as { data?: unknown }).data ?? state.raw) : null;
  const columns = rows?.length ? Array.from(new Set(rows.slice(0, 20).flatMap((r) => Object.keys(r)))).filter((k) => !/^(raw|payload|evidenceIds)$/i.test(k)).slice(0, 6) : [];

  return (
    <div className="space-y-4">
      {!state.loading && state.ok && rows ? <p className="n-mono text-[12px] tabular-nums text-[var(--fg-3)]">{rows.length} record{rows.length === 1 ? "" : "s"}</p> : null}
      {state.loading ? (
        <div className="grid gap-2" role="status" aria-label="Loading">
          {[0, 1, 2, 3].map((i) => <span key={i} className="n-skel h-11 w-full" />)}
        </div>
      ) : !state.ok ? (
        <p className="n-notice n-notice--warn">{state.message ?? "This resource is unavailable for your account right now."}</p>
      ) : rows && rows.length ? (
        <div className="n-table-wrap">
          <table className="n-table">
            <thead>
              <tr>{columns.map((c) => <th key={c}>{c.replace(/([a-z])([A-Z])/g, "$1 $2")}</th>)}</tr>
            </thead>
            <tbody>
              {rows.slice(0, 100).map((r, i) => (
                <tr key={String(r.id ?? i)}>
                  {columns.map((c, j) => (
                    <td key={c} className={j === 0 ? "n-cell-strong" : /at$|date|time/i.test(c) ? "n-mono text-[12px]" : ""}>{cellText(r[c])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyPanel icon={<Telescope className="h-4 w-4" />} title={`No ${copy.title.toLowerCase()} yet`} body={copy.empty} />
      )}
      {state.raw ? (
        <details className="group">
          <summary className="cursor-pointer text-[12px] text-[var(--fg-4)] hover:text-[var(--fg-2)]">Raw response</summary>
          <NdCode className="mt-2 max-h-80 overflow-auto">{JSON.stringify(state.raw, null, 2).slice(0, 8000)}</NdCode>
        </details>
      ) : null}
    </div>
  );
}

export function BillingBoard() {
  const { snap, refresh } = useNoroSession();
  // One primary action: the product the visitor came to start (?product=), else their preferred product.
  const requested = useSearchParams().get("product");
  const focus = requested && isLaunchProduct(requested) ? requested : snap?.account.preferredProduct ?? null;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const activationStarted = useRef(false);
  const enabled = checkoutAvailable(snap?.billing);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (!sessionId && params.get("billing") !== "managed") return;
    let alive = true;
    void fetch("/api/noro-data/billing/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sessionId ? { sessionId } : { sync: true }) }).then(async response => {
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error("pending");
      const updated = await refresh();
      const product = params.get("product");
      if (alive && product && isLaunchProduct(product) && params.has("returnTo") && updated?.subscriptions?.[product] &&
          ["TRIAL", "ACTIVE"].includes(updated.subscriptions[product].status) && updated.subscriptions[product].limit > 0) {
        window.location.assign(productReturnPath(product, params.get("returnTo"))); return;
      }
      if (alive) setMessage("Subscription updated. Your allowance and billing dates are shown below.");
    }).catch(() => { if (alive) setMessage("Subscription confirmation is pending. Refresh this page shortly; do not start another checkout."); });
    return () => { alive = false; };
  }, [refresh]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const product = params.get("product");
    if (!enabled || activationStarted.current || params.get("activate") !== "1" || !product || !isLaunchProduct(product)) return;
    activationStarted.current = true;
    // Remove one-shot activation before leaving: cancel/back never loops into Checkout.
    params.delete("activate");
    window.history.replaceState(null, "", `${window.location.pathname}?${params}${window.location.hash}`);
    void billingAction(product);
  }, [enabled]);
  async function billingAction(product?: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/noro-data/billing/${product ? "checkout" : "portal"}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product, returnTo: new URLSearchParams(window.location.search).get("returnTo") }) });
      const result = await response.json();
      if (response.ok && result.url) window.location.assign(result.url);
      else setMessage(billingRecoveryCopy(result.code ?? null));
    } catch { setMessage("Billing is temporarily unavailable. Please try again shortly."); }
    finally { setBusy(false); }
  }
  const date = (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "—");
  return (
    <section>
      <p className="n-small max-w-3xl">
        Card required. $0 today for a 2-day free trial, then the selected monthly price is charged automatically every month unless you cancel before the trial ends. Each subscription includes only its own product. Your first charge date appears after Stripe creates the trial.
      </p>
      {isTestBilling(snap?.billing)
        ? <p role="note" data-testid="billing-test-mode" className="n-notice n-notice--warn mt-4">{TEST_BILLING_NOTICE}</p>
        : snap?.billing?.notice ? <p className="n-notice mt-4">{snap.billing.notice}</p> : null}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {Object.entries(LAUNCH_OFFERS).map(([product, offer]) => {
          const state = snap?.subscriptions?.[product as NoroProductId];
          const trialUsed = Boolean(state?.trialUsed);
          const status = state?.status ?? "NOT_STARTED";
          const live = ["TRIAL", "ACTIVE"].includes(String(status).toUpperCase());
          const pct = state && state.limit > 0 ? Math.min(100, (state.used / state.limit) * 100) : 0;
          const nav = PRODUCT_NAV.find((p) => p.key === product);
          const subscribeLabel = trialUsed ? `Subscribe — $${offer.monthlyUsd}/month, charged today` : "Start free trial — $0 today";
          return (
            <article key={product} id={product} className="n-card flex scroll-mt-24 flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {nav ? <ProductIcon product={nav.key} size="lg" /> : <span className="n-product-icon n-product-icon--lg" style={{ ["--accent" as string]: "#2E7FFF" }}><CodeXml strokeWidth={1.8} /></span>}
                  <div>
                    <h3 className="text-[16px] font-semibold">{brandCopy(offer.name)}</h3>
                    <p className="text-[13px] text-[var(--fg-3)]">${offer.monthlyUsd}/month after trial · $0 today</p>
                  </div>
                </div>
                <span className={`n-status ${live ? "n-status--official" : "n-status--missing"}`}>{String(status).replaceAll("_", " ").toLowerCase()}</span>
              </div>
              <div className="mt-5">
                <div className="flex justify-between text-[12px] text-[var(--fg-3)]">
                  <span>{offer.unit}</span>
                  <span className="n-mono tabular-nums">{state?.used ?? 0} / {state?.limit ?? 0}</span>
                </div>
                <span className="n-meter mt-2 block"><span style={{ width: `${pct}%` }} /></span>
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--line-1)] pt-4 text-[12px]">
                <div><dt className="text-[var(--fg-4)]">Trial ends</dt><dd className="n-mono mt-1 text-[var(--fg-2)]">{date(state?.trialEnds)}</dd></div>
                <div><dt className="text-[var(--fg-4)]">Next charge</dt><dd className="n-mono mt-1 text-[var(--fg-2)]">{date(state?.nextCharge)}</dd></div>
                <div><dt className="text-[var(--fg-4)]">Remaining</dt><dd className="n-mono mt-1 text-[var(--fg-2)]">{state?.remaining ?? 0}</dd></div>
              </dl>
              <p className="n-small mt-4 flex-1">{offer.free} {offer.unit} during the 2-day trial; then {offer.limit.toLocaleString("en-US")} per billing month.</p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                {state?.canManage ? (
                  <button disabled={busy} onClick={() => void billingAction()} className="n-btn n-btn--secondary n-btn--sm">Cancel / Manage billing</button>
                ) : (
                  <button disabled={!enabled || busy} onClick={() => void billingAction(product)} className={`n-btn n-btn--sm ${product === focus ? "n-btn--primary" : "n-btn--secondary"}`}>{subscribeLabel}</button>
                )}
                <Link href={offer.href} className="n-btn n-btn--ghost n-btn--sm">Open {offer.name.replace(/^NORO /, "")}</Link>
              </div>
              {trialUsed && !state?.canManage ? <p className="n-small mt-2">You already used the free trial for this product. Subscribing starts billing today.</p> : null}
              <p className="n-mono mt-3 text-[12px] text-[var(--fg-4)]">Cancel in Stripe through Manage billing before trial end to avoid the first charge.</p>
            </article>
          );
        })}
      </div>
      {message ? <p className="n-notice n-notice--brand mt-5" role="status">{message}</p> : null}
    </section>
  );
}

const sentence = (v: string) => v.charAt(0).toUpperCase() + v.slice(1).toLowerCase();

export function ProductSelector() {
  const { snap, post } = useNoroSession();
  const router = useRouter();
  return (
    <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-8">
      <AuthGate>
        <header className="flex items-start gap-4 border-b border-[var(--line-1)] pb-6">
          <N0roMark size={48} className="hidden flex-none sm:block" />
          <div className="min-w-0 max-w-xl">
            <p className="n-eyebrow">Workspace</p>
            <h1 className="mt-2 text-[24px] font-semibold tracking-[-0.03em] sm:text-[32px]">Welcome back.</h1>
            <p className="mt-2 break-words text-[14px] text-[var(--fg-3)]">Signed in as <span className="text-[var(--fg-1)]">{snap?.account.email}</span>. Pick up where you left off, or start in another product.</p>
          </div>
        </header>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {PRODUCT_NAV.map((p) => {
            const sub = p.key === "commerce" ? undefined : snap?.subscriptions?.[p.key as NoroProductId | "verify"];
            const status = p.key === "commerce" ? "Included" : sub?.status ? sentence(String(sub.status).replaceAll("_", " ")) : "Not started";
            const preferred = snap?.account.preferredProduct === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  if (p.key === "leads" || p.key === "intelligence") void post({ action: "set_product", product: p.key });
                  router.push(p.href);
                }}
                className="n-card n-card--interactive group flex flex-col p-5 text-left sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <ProductIcon product={p.key} size="lg" />
                  <span className="flex items-center gap-2">
                    {preferred ? <span className="n-chip n-chip--mono !h-5">Last used</span> : null}
                    <span className="n-chip n-chip--mono !h-5">{status}</span>
                  </span>
                </div>
                <p className="mt-6 text-[16px] font-semibold tracking-[-0.02em]">{p.label}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-[var(--fg-3)]">{p.description}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium" style={{ color: p.accent }}>
                  Open {p.label} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            { href: "/data/api", label: "API & keys", body: "Endpoints, keys and the playground.", product: "api" as const },
            { href: "/data/billing", label: "Billing", body: "Trials, allowances and next charges." },
            { href: "/data/account", label: "Account", body: "Profile and workspace settings." },
          ].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              // Choosing API from the workspace home records it as the preferred product, as before the redesign.
              onClick={"product" in l ? () => void post({ action: "set_product", product: l.product }) : undefined}
              className="n-card n-card--interactive flex items-center justify-between gap-3 p-4"
            >
              <span>
                <span className="block text-[14px] font-semibold">{l.label}</span>
                <span className="block text-[13px] text-[var(--fg-3)]">{l.body}</span>
              </span>
              <ArrowUpRight className="h-4 w-4 text-[var(--fg-3)]" />
            </Link>
          ))}
        </div>
      </AuthGate>
    </main>
  );
}
