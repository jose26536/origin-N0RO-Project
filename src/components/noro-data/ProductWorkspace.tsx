"use client";
import { billingRecoveryCopy } from "@/lib/noro-data/billing-recovery-copy";

import { OutreachPanel } from "./OutreachPanel";
import Link from "next/link";
import { BillingConfirmation, BillingControls } from "./BillingControls";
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
import { DashboardHero } from "./DashboardHero";
import { OperatingBrief } from "./OperatingBrief";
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
  const spec = PRODUCT_ROUTE_MAP[product];
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6">
      <DashboardHero product={spec.name} title={spec.title} subtitle={spec.subtitle} accent={spec.accent} />
      <OperatingBrief product={product} />
      <AuthGate product={product}>
        <WorkspaceInner product={product} />
      </AuthGate>
    </main>
  );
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
      {snap?.launchUsage?.[product] ? <div className="mb-6 rounded-xl border border-white/10 px-4 py-3 text-sm text-stone-300">{snap.launchUsage[product].period === "month" ? "Monthly" : snap.launchUsage[product].period === "trial" ? "Trial" : "Locked"} {snap.launchUsage[product].unit}: USED {snap.launchUsage[product].used} / LIMIT {snap.launchUsage[product].limit} / REMAINING {snap.launchUsage[product].remaining}<span className="ml-3 text-stone-500">{snap.launchUsage[product].period === "month" ? "Paid billing period" : "Card-required trial"}</span></div> : null}
      {snap?.launchUsage?.[product]?.limit === 0 ? <div className="mb-6 rounded-xl border border-violet-400/30 p-5"><p>Start a card-required 2-day trial for this product. $0 today, then ${LAUNCH_OFFERS[product].monthlyUsd} every month automatically unless you cancel before trial end.</p><Link className="mt-3 inline-block text-violet-300" href={`/data/billing?product=${product}#${product}`}>Start free trial / Manage billing →</Link></div> : null}
      {error ? (
        <p className="mb-4 text-[13px] text-rose-300" role="alert">
          {error.message}
          {error.code === "plan_limit" ? (
            <>
              {" "}
              <Link className="text-violet-300 underline-offset-2 hover:underline" href={`/data/billing?product=${product}#${product}`}>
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
          <ul className="space-y-2 text-[13px] text-[#c4c2d0]">
            {endpoints.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2 border-b border-white/[0.04] py-2">
                <span className="font-mono text-[12px]">/api/v1/noro-data/{c.category}/{c.action}</span>
                <span className="text-[#6b7280]">{c.credits} credits</span>
              </li>
            ))}
          </ul>
        </DataPanel>
      ) : null}

      {product === "api" && tab === "keys" ? <KeysPanel /> : null}
      {tab === "usage" ? <UsagePanel /> : null}
      {tab === "billing" ? <BillingBoard /> : null}

      {product === "leads" && tab === "discover" ? (
        <>
        <Link href="/data/leads/shopify" className="noro-btn noro-btn-secondary">Explore source-backed Shopify storefronts</Link>
        <NoroAi
          product="leads"
          busy={busy}
          onAsk={ask}
          onOpen={(hit) => void openCompany(hit.id)}
          onSave={(hit) => void saveHit(hit.id, hit.name)}

        />
        <IcpBuilder />
        </>
      ) : null}

      {product === "leads" && tab === "people" ? (
        <EmptyState title="Contacts are not included" body="NORO Leads qualifies companies from stored evidence. People and paid enrichment are not part of this workspace." />
      ) : null}

      {product === "leads" && tab === "companies" ? (
        profile ? (
          <CompanyProfile company={profile} />
        ) : (
          <EmptyState title="Open a company from Discover" body="Company pages read the same canonical graph as API and Intelligence." />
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
              <li key={thread.id} className="rounded-xl border border-white/[0.08] p-4">
                <p className="text-[14px] font-semibold text-white">{thread.companyName}</p>
                <p className="mt-1 text-[13px] text-[#9b98a8]">{thread.snippet}</p>
                <p className="mt-2 text-[11px] text-[#6b7280]">{thread.at.slice(0, 19)}</p>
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
        <div className="grid gap-3 md:grid-cols-5">
          {PIPELINE_COLUMNS.map((col) => (
            <div key={col.id} className="rounded-xl border border-white/[0.08] bg-[#0e1118] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b8a99]">{col.label}</p>
              <div className="mt-3 space-y-2">
                {pipeline.filter((c) => c.column === col.id).map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className="w-full rounded-lg border border-white/[0.06] px-3 py-2 text-left text-[13px] text-white"
                    onClick={() => void openCompany(card.companyId)}
                  >
                    {card.name}
                  </button>
                ))}
                {pipeline.filter((c) => c.column === col.id).length === 0 ? (
                  <p className="text-[12px] text-[#6b7280]">Empty</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {product === "intelligence" && (tab === "research" || tab === "overview") ? (
        <NoroAi
          product="intelligence"
          initialQuery={searchParams.get("q") ?? undefined}
          busy={busy}
          onAsk={ask}
          onOpen={(hit) => void openCompany(hit.id)}
          onWatch={(hit) => void post({ action: "intel", resource: "watchlists", method: "POST", input: { name: hit.name, entityId: hit.id } })}
        />
      ) : null}

      {product === "intelligence" && tab === "companies" ? (
        profile ? <IntelCompany company={profile} /> : <EmptyState title="Use NORO AI, then open a company" body="Identity, changes, evidence and next steps come from stored snapshots." />
      ) : null}

      {["signals", "changes", "trends", "watchlists"].includes(tab) && product === "intelligence" ? (
        <IntelResource tab={tab} />
      ) : null}

      {profile && product !== "intelligence" && tab !== "companies" ? (
        <div className="mt-6">
          <CompanyProfile company={profile} />
        </div>
      ) : null}

      <p className="mt-10 text-[12px] text-[#6b7280]">{spec.value}</p>
      <FeedbackPrompt product={product} ready={acted} />
    </>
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
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="noro-code">
          <p className="noro-caption mb-3 text-[#6E7281]">Request example</p>
          <pre className="whitespace-pre-wrap">
            <span className="tok-key">$</span> curl -X POST{"\n"}
            {"  "}
            <span className="tok-str">https://api.noro.com/verify</span> \{`\n`}
            {"  "}-H <span className="tok-str">&quot;Authorization: Bearer {sample}&quot;</span> \{`\n`}
            {"  "}-d <span className="tok-str">&apos;{`{"company":"Apple Inc."}`}&apos;</span>
          </pre>
          <p className="noro-caption mb-2 mt-6 text-[#6E7281]">Response</p>
          <pre className="whitespace-pre-wrap">
            <span className="tok-pun">{"{"}</span>
            {"\n"}
            {"  "}
            <span className="tok-key">&quot;status&quot;</span>
            <span className="tok-pun">:</span> <span className="tok-str">&quot;official&quot;</span>
            <span className="tok-pun">,</span>
            {"\n"}
            {"  "}
            <span className="tok-key">&quot;confidence&quot;</span>
            <span className="tok-pun">:</span> <span className="tok-num">0.998</span>
            <span className="tok-pun">,</span>
            {"\n"}
            {"  "}
            <span className="tok-key">&quot;sources&quot;</span>
            <span className="tok-pun">:</span> <span className="tok-pun">[</span>
            <span className="tok-str">&quot;sec&quot;</span>
            <span className="tok-pun">,</span> <span className="tok-str">&quot;state&quot;</span>
            <span className="tok-pun">]</span>
            <span className="tok-pun">,</span>
            {"\n"}
            {"  "}
            <span className="tok-key">&quot;last_verified&quot;</span>
            <span className="tok-pun">:</span> <span className="tok-str">&quot;2024-01-15&quot;</span>
            {"\n"}
            <span className="tok-pun">{"}"}</span>
          </pre>
          <p className="mt-4 text-[12px] text-[#6E7281]">
            Live path uses <span className="font-mono text-[#A8AABC]">/api/v1/noro-data/…</span> on n0ro.com.
          </p>
          <details className="mt-3">
            <summary className="cursor-pointer text-[12px] text-[#00D9FF]">Show live curl</summary>
            <NdCode className="mt-2">{curl}</NdCode>
          </details>
        </div>
        <div className="flex flex-col justify-center">
          <ol className="space-y-4 text-sm text-[#D4D7E3]">
            <li>
              <span className="font-mono text-[#2E7FFF]">01</span>
              <span className="ml-2 font-semibold text-white">Issue a key</span>
              <p className="mt-1 text-[#A8AABC]">Mint a secret once. Keep it server-side.</p>
            </li>
            <li>
              <span className="font-mono text-[#2E7FFF]">02</span>
              <span className="ml-2 font-semibold text-white">Call an endpoint</span>
              <p className="mt-1 text-[#A8AABC]">Company search, profiles, signals — same graph.</p>
            </li>
            <li>
              <span className="font-mono text-[#2E7FFF]">03</span>
              <span className="ml-2 font-semibold text-white">Inspect provenance</span>
              <p className="mt-1 text-[#A8AABC]">Every response carries source attribution.</p>
            </li>
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/data/docs" className="noro-btn noro-btn-primary">
              Open Docs →
            </Link>
            <Link href="/data/api?tab=playground" className="noro-btn noro-btn-secondary">
              Playground
            </Link>
          </div>
        </div>
      </div>
      <DataPanel title="Your API key" kicker="Keep secret">
        <NdCode>{sample}</NdCode>
        {sample === "noro_YOUR_KEY" ? (
          <p className="mt-2 text-[12px] text-[#A8AABC]">
            Issue a key in API keys. The plaintext secret is shown once.
          </p>
        ) : null}
      </DataPanel>
      <NoroAi product="api" busy={busy} onAsk={onAsk} onApi={onApi} />
    </div>
  );
}

function KeysPanel() {
  const { snap, post } = useNoroSession();
  return (
    <DataPanel
      title="API keys"
      kicker="noro_"
      action={
        <NdButton variant="secondary" onClick={() => void post({ action: "issue_key", name: "workspace" })}>
          Issue key
        </NdButton>
      }
    >
      <ul className="space-y-2 text-[13px]">
        {(snap?.keys ?? []).map((k) => (
          <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2">
            <span className="font-mono text-white">{k.plaintextOnce ?? k.prefix}</span>
            <span className="text-[#6b7280]">{k.revokedAt ? "revoked" : "active"}</span>
          </li>
        ))}
      </ul>
    </DataPanel>
  );
}

function UsagePanel() {
  const { snap } = useNoroSession();
  const rows = snap?.usage ?? [];
  if (!rows.length) {
    return <EmptyState title="No usage yet" body="Playground and API calls appear here after they succeed or fail. Nothing is padded." />;
  }
  return (
    <DataPanel title="Usage" kicker={`${rows.length} events`}>
      <ul className="space-y-2 font-mono text-[12px] text-[#c4c2d0]">
        {rows.slice(0, 40).map((u) => (
          <li key={u.id}>
            {u.createdAt} · {u.endpoint} · {u.status} · {u.credits} cr
          </li>
        ))}
      </ul>
    </DataPanel>
  );
}

function ListsPanel() {
  const { snap, post } = useNoroSession();
  const [name, setName] = useState("ICP");
  const lists = snap?.lists ?? [];
  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void post({ action: "save_list", name, product: "leads" });
        }}
      >
        <NdInput value={name} onChange={(e) => setName(e.target.value)} placeholder="List name" />
        <NdButton type="submit">Save list</NdButton>
      </form>
      {lists.length === 0 ? (
        <EmptyState title="No lists yet" body="Save companies from Discover. Lists are stored on your account, not a second database." />
      ) : (
        lists.map((list) => (
          <DataPanel key={list.id} title={list.name} kicker={`${list.items.length} records`}>
            <ul className="space-y-1 text-[13px] text-[#c4c2d0]">
              {list.items.map((item) => (
                <li key={item.id}>{String(item.payload.name ?? item.entityId)}</li>
              ))}
            </ul>
          </DataPanel>
        ))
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
        <p className="mt-2 text-[12px] text-[#6b7280]">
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
                <span className="mt-1 block text-[11px] uppercase tracking-[0.12em] text-[#6b7280]">
                  {c.status}
                  {c.senderConnected ? "" : " · sender not connected"}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {campaigns.length === 0 ? (
          <p className="mt-4 text-[13px] text-[#6b7280]">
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
  sender,
  actionNote,
  onChange,
  onConnect,
  onSchedule,
  onSend,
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
    <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4">
      <NdInput value={campaign.name} onChange={(e) => onChange({ ...campaign, name: e.target.value })} />
      <label className="block text-[12px] text-[#9b98a8]">
        NORO list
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
      <p className="text-[12px] text-[#9b98a8]">
        Status {campaign.status} · timezone {campaign.timezone} · window {campaign.sendWindow} · stop-on-reply.{" "}
        {campaign.note}
      </p>
      {campaign.steps.map((step, i) => (
        <div key={step.id} className="rounded-xl border border-white/[0.06] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b8a99]">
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
      <OutreachPanel campaignId={campaign.id} />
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
        <span className="self-center text-[12px] text-[#6b7280]">Fixed template with merge variables, not AI-generated. Evidence-backed drafts come from approved ICP research.</span>

      </div>
    </div>
  );
}

function IntelCompany({ company }: { company: CompanyDetail }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <DataPanel title="What is this company?" kicker="Identity">
          <p className="text-[15px] text-white">{company.name}</p>
          <p className="mt-2 text-[13px] text-[#9b98a8]">
            {[company.domain, company.country, company.industry, company.companyClass].filter(Boolean).join(" · ") ||
              "Stored identity fields are sparse for this record."}
          </p>
        </DataPanel>
        <DataPanel title="What changed?" kicker="History">
          {(company.changes ?? []).length ? (
            <ul className="space-y-2 text-[13px] text-[#c4c2d0]">
              {(company.changes ?? []).slice(0, 6).map((c) => (
                <li key={c.id}>
                  {c.at.slice(0, 10)} · {c.title}
                  {c.detail ? ` · ${c.detail}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[#9b98a8]">No stored change events for this company.</p>
          )}
        </DataPanel>
        <DataPanel title="Why does it matter?" kicker="Signals">
          {(company.signals ?? []).length ? (
            <ul className="space-y-1 text-[13px] text-[#c4c2d0]">
              {(company.signals ?? []).map((s) => (
                <li key={s.id}>
                  {s.kind}
                  {s.value != null ? ` · ${s.value}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[#9b98a8]">No derived signals stored.</p>
          )}
        </DataPanel>
        <DataPanel title="What evidence supports it?" kicker="Provenance">
          <p className="text-[13px] text-[#c4c2d0]">{(company.sources ?? []).join(", ") || "Source provenance is empty on this record."}</p>
        </DataPanel>
      </div>
      <DataPanel title="What should I explore next?" kicker="Actions">
        <div className="flex flex-wrap gap-2">
          <Link href="/data/intelligence?tab=signals" className="text-[13px] text-[#c4b5fd]">
            Signals
          </Link>
          <Link href="/data/leads?tab=discover" className="text-[13px] text-[#c4b5fd]">
            Find similar (Leads)
          </Link>
          <Link href="/data/api?tab=playground" className="text-[13px] text-[#c4b5fd]">
            Query via API
          </Link>
        </div>
      </DataPanel>
      <CompanyProfile company={company} />
    </div>
  );
}

function IntelResource({ tab }: { tab: string }) {
  const { post } = useNoroSession();
  const [body, setBody] = useState<string>("");
  useEffect(() => {
    const resource = tab === "changes" ? "changes" : tab;
    void post({ action: "intel", resource, method: "GET" }).then((json) =>
      setBody(JSON.stringify(json.result ?? json, null, 2)),
    );
  }, [tab, post]);
  return (
    <DataPanel title={tab} kicker="Stored graph">
      {body ? <NdCode>{body.slice(0, 8000)}</NdCode> : <p className="text-[13px] text-[#9b98a8]">Loading stored resource…</p>}
    </DataPanel>
  );
}

export function BillingBoard() {
  const { snap, refresh } = useNoroSession();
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
  const date = (value: string | null | undefined) => value ? new Date(value).toLocaleString() : "—";
  return (
    <section>
      <h2 className="text-2xl font-semibold">Your subscriptions</h2>
      <p className="mt-2 text-stone-400">
        Card required. $0 today for a 2-day free trial, then the selected monthly price is charged automatically every month unless you cancel before the trial ends. Each subscription includes only its own product. Your first charge date appears after Stripe creates the trial.
      </p>
      {isTestBilling(snap?.billing) ? <p role="note" data-testid="billing-test-mode" className="mt-4 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">{TEST_BILLING_NOTICE}</p> : null}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {Object.entries(LAUNCH_OFFERS).map(([product, offer]) => {
          const state = snap?.subscriptions?.[product as NoroProductId];
          const trialUsed = Boolean(state?.trialUsed);
          const subscribeLabel = trialUsed
            ? `Subscribe — $${offer.monthlyUsd}/month, charged today`
            : "Start free trial — $0 today";
          return (
            <article key={product} id={product} className="rounded-xl border border-white/10 p-5">
              <h3 className="text-lg font-semibold">{offer.name}</h3>
              <p className="mt-3">
                {offer.free} {offer.unit} during the 2-day trial; then {offer.limit.toLocaleString()} per billing month.
              </p>
              <p className="mt-2">PRICE: ${offer.monthlyUsd} every month after trial · $0 today</p>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <dt>STATUS</dt>
                <dd>{state?.status ?? "NOT_STARTED"}</dd>
                <dt>TRIAL ENDS</dt>
                <dd>{date(state?.trialEnds)}</dd>
                <dt>NEXT CHARGE</dt>
                <dd>{date(state?.nextCharge)}</dd>
                <dt>USED</dt>
                <dd>{state?.used ?? 0}</dd>
                <dt>LIMIT</dt>
                <dd>{state?.limit ?? 0}</dd>
                <dt>REMAINING</dt>
                <dd>{state?.remaining ?? 0}</dd>
              </dl>
              {state?.canManage ? (
                <button disabled={busy} onClick={() => void billingAction()} className="mt-4 rounded-lg border border-white/20 px-4 py-2">
                  Cancel / Manage billing
                </button>
              ) : (
                <button
                  disabled={!enabled || busy}
                  onClick={() => void billingAction(product)}
                  className="mt-4 rounded-lg bg-violet-500 px-4 py-2 disabled:opacity-50"
                >
                  {subscribeLabel}
                </button>
              )}
              {trialUsed && !state?.canManage ? (
                <p className="mt-2 text-xs text-stone-400">You already used the free trial for this product. Subscribing starts billing today.</p>
              ) : null}
              <p className="mt-3 text-xs text-stone-400">Cancel in Stripe through Manage billing before trial end to avoid the first charge.</p>
              <Link href={offer.href} className="mt-3 inline-block text-violet-300">Open {offer.name}</Link>
            </article>
          );
        })}
      </div>
      {message ? <p className="mt-4" role="status">{message}</p> : null}
    </section>
  );
}

export function ProductSelector() {
  const { snap, post } = useNoroSession();
  const router = useRouter();
  return (
    <AuthGate>
      <main className="mx-auto max-w-[980px] px-4 py-12 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c4b5fd]">NORO</p>
        <h1 className="mt-3 text-[2.4rem] font-black tracking-tight text-white">Choose how to work.</h1>
        <p className="mt-3 max-w-xl text-[15px] text-[#9b98a8]">
          Signed in as {snap?.account.email}. Choose API access, a sourced answer, or qualified companies.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {(["api", "leads", "intelligence"] as const).map((id) => {
            const p = PRODUCT_ROUTE_MAP[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  void post({ action: "set_product", product: id });
                  router.push(p.href);
                }}
                className="rounded-2xl border border-white/[0.08] bg-[#0e1118] p-5 text-left hover:border-violet-400/40"
              >
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#c4b5fd]">{p.name}</p>
                <p className="mt-3 text-[16px] font-semibold text-white">{p.value}</p>
                <p className="mt-3 text-[12px] text-[#6b7280]">{p.audience}</p>
              </button>
            );
          })}
        </div>
        <p className="mt-8 max-w-xl text-[13px] text-[#6b7280]">
          Start with a company check in NORO Verify, or choose a workspace above.
        </p>
      </main>
    </AuthGate>
  );
}
