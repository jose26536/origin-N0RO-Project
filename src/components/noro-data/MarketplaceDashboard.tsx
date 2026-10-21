"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { AuthGate } from "./AuthGate";
import { NdButton, NdInput } from "./ui";
import { useNoroSession } from "./session";

type Tab = "seller" | "buyer" | "admin" | "profile";

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { "content-type": "application/json" }
        : {}),
      ...(init?.headers || {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

const FLOW_STEPS = [
  "1. Compte + upload (CSV/JSON · Excel→CSV · API later)",
  "2. Private storage (ID · version · source)",
  "3. 6 AI Agents (inspect → clean → resolve → enrich → gate → product)",
  "4. Quality report (accept or reprocess)",
  "5. Product listing (price · licence · CSV/API · publish after quality+rights)",
] as const;

function MarketplaceInner() {
  const { snap } = useNoroSession();
  const [tab, setTab] = useState<Tab>("profile");
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [datasets, setDatasets] = useState<Array<Record<string, unknown>>>([]);
  const [catalog, setCatalog] = useState<Array<Record<string, unknown>>>([]);
  const [queue, setQueue] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [booted, setBooted] = useState(false);
  const [adminReason, setAdminReason] = useState("Reviewed with documented rationale");

  const [form, setForm] = useState({
    role: "seller",
    displayName: "",
    organization: "",
    country: "",
    businessContact: "",
    website: "",
    businessType: "data_provider",
  });
  const [draft, setDraft] = useState({
    title: "",
    represents: "",
    origin: "",
    licenceName: "",
    hasShareSellRights: true,
    proposedPriceCents: "10000",
    apiConnectionRequested: false,
  });
  const [productForm, setProductForm] = useState({
    priceCents: "10000",
    pricingModel: "one_time",
    deliveryCsv: true,
    deliveryJson: true,
    deliveryApi: true,
    licenceName: "",
    buyerPermissions: "CSV/JSON download and/or API under listed licence after purchase.",
  });
  const [rightsForm, setRightsForm] = useState({
    sourceName: "",
    licenceName: "",
    ownershipAuthority: "",
    collectionMethod: "First-party collection",
    containsPersonalData: false,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [apiUrl, setApiUrl] = useState("");
  const [apiToken, setApiToken] = useState("");

  const refreshProfile = useCallback(async () => {
    const { json } = await api("/api/noro-data/marketplace/profile");
    if (json.ok) setProfile((json.profile as Record<string, unknown>) ?? null);
  }, []);

  const refreshSeller = useCallback(async () => {
    const { json } = await api("/api/noro-data/marketplace/seller/datasets");
    if (json.ok) setDatasets((json.datasets as Array<Record<string, unknown>>) || []);
  }, []);

  const refreshCatalog = useCallback(async () => {
    const { json } = await api("/api/noro-data/marketplace/catalog");
    if (json.ok) setCatalog((json.listings as Array<Record<string, unknown>>) || []);
  }, []);

  const refreshAdmin = useCallback(async () => {
    const { res, json } = await api("/api/noro-data/marketplace/admin/queue");
    if (res.ok && json.ok) setQueue((json.queue as Array<Record<string, unknown>>) || []);
    else setQueue([]);
  }, []);

  async function selectTab(t: Tab) {
    setTab(t);
    if (t === "seller") await refreshSeller();
    if (t === "admin") await refreshAdmin();
    if (t === "buyer") await refreshCatalog();
    if (t === "profile") await refreshProfile();
  }

  async function bootstrap() {
    if (booted) return;
    setBooted(true);
    await Promise.all([refreshProfile(), refreshCatalog()]);
  }

  async function saveProfile() {
    setBusy(true);
    setError(null);
    const { res, json } = await api("/api/noro-data/marketplace/profile", {
      method: "PUT",
      body: JSON.stringify(form),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code || "Could not save profile"));
      return;
    }
    setProfile(json.profile as Record<string, unknown>);
    setMessage("Profile saved.");
  }

  async function createDataset() {
    setBusy(true);
    setError(null);
    const { res, json } = await api("/api/noro-data/marketplace/seller/datasets", {
      method: "POST",
      body: JSON.stringify({
        title: draft.title,
        description: draft.represents,
        represents: draft.represents,
        origin: draft.origin,
        licenceName: draft.licenceName,
        hasShareSellRights: draft.hasShareSellRights,
        apiConnectionRequested: draft.apiConnectionRequested,
        proposedPriceCents: Number(draft.proposedPriceCents) || null,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage(`Dataset created: ${(json.dataset as { id: string }).id}`);
    setSelectedId((json.dataset as { id: string }).id);
    setRightsForm((r) => ({
      ...r,
      sourceName: draft.origin || r.sourceName,
      licenceName: draft.licenceName || r.licenceName,
      ownershipAuthority: form.organization || r.ownershipAuthority,
    }));
    setProductForm((p) => ({
      ...p,
      priceCents: draft.proposedPriceCents || p.priceCents,
      licenceName: draft.licenceName || p.licenceName,
    }));
    void refreshSeller();
  }

  async function uploadCsv(file: File) {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("file", file);
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${selectedId}/import`, {
      method: "POST",
      body: fd,
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    const pipe = json.pipeline as
      | { originalRowCount: number; processedRowCount: number; version: number }
      | undefined;
    setMessage(
      pipe
        ? `Pipeline v${pipe.version}: ${pipe.originalRowCount} → ${pipe.processedRowCount} rows. Review quality report.`
        : `Import scanned. Status=${(json.dataset as { status: string }).status}`,
    );
    setDetail(json as Record<string, unknown>);
    void refreshSeller();
  }

  async function connectApiSource() {
    if (!selectedId || !apiUrl.trim()) return;
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${selectedId}/api-source`, {
      method: "POST",
      body: JSON.stringify({
        url: apiUrl.trim(),
        bearerToken: apiToken.trim() || undefined,
        format: "auto",
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    const pipe = json.pipeline as
      | { originalRowCount: number; processedRowCount: number; version: number }
      | undefined;
    setMessage(
      pipe
        ? `API source imported · pipeline v${pipe.version}: ${pipe.originalRowCount} → ${pipe.processedRowCount}`
        : "API source imported.",
    );
    setDetail(json as Record<string, unknown>);
    void refreshSeller();
  }

  async function submitRights() {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${selectedId}/rights`, {
      method: "POST",
      body: JSON.stringify({
        sourceName: rightsForm.sourceName || draft.origin || "Seller-declared source",
        ownershipAuthority: rightsForm.ownershipAuthority || form.organization || "Seller organization",
        collectionMethod: rightsForm.collectionMethod,
        licenceName: rightsForm.licenceName || draft.licenceName || "Custom commercial licence",
        licenceUrl: null,
        dateCollected: new Date().toISOString().slice(0, 10),
        updateFrequency: "Monthly",
        intendedResaleRights: "API and download to paying customers after N0RO approval",
        redistributionPermitted: true,
        commercialUsePermitted: true,
        attributionRequired: true,
        derivativeWorksPermitted: true,
        sublicensingPermitted: false,
        containsPersonalData: rightsForm.containsPersonalData,
        sellerAttestationAccepted: true,
        notes: "Submitted via marketplace owner flow",
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage(`Rights submitted. Legal=${(json.rights as { status: string }).status}`);
    void refreshSeller();
    void loadDetail(selectedId);
  }

  async function ownerQuality(decision: "accept" | "reprocess") {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    const { res, json } = await api(
      `/api/noro-data/marketplace/datasets/${selectedId}/owner-quality`,
      {
        method: "POST",
        body: JSON.stringify({
          decision,
          reason: decision === "reprocess" ? "Owner rejected quality; send back to processing" : undefined,
        }),
      },
    );
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage(decision === "accept" ? "Quality accepted." : "Sent back to processing — re-upload to re-run agents.");
    void loadDetail(selectedId);
    void refreshSeller();
  }

  async function saveProduct() {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    const deliveryModes: Array<"csv_download" | "json_download" | "api"> = [];
    if (productForm.deliveryCsv) deliveryModes.push("csv_download");
    if (productForm.deliveryJson) deliveryModes.push("json_download");
    if (productForm.deliveryApi) deliveryModes.push("api");
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${selectedId}/product`, {
      method: "PUT",
      body: JSON.stringify({
        priceCents: Number(productForm.priceCents) || null,
        pricingModel: productForm.pricingModel,
        deliveryModes,
        licenceName: productForm.licenceName || draft.licenceName,
        buyerPermissions: productForm.buyerPermissions,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage("Product listing saved (publish still requires quality + rights approval).");
    void loadDetail(selectedId);
  }

  async function loadDetail(id: string) {
    setSelectedId(id);
    const { json } = await api(`/api/noro-data/marketplace/datasets/${id}`);
    if (json.ok) {
      setDetail(json as Record<string, unknown>);
      const product = json.product as
        | {
            priceCents?: number | null;
            pricingModel?: string;
            deliveryModes?: string[];
            licenceName?: string;
            buyerPermissions?: string;
          }
        | undefined;
      if (product) {
        setProductForm({
          priceCents: String(product.priceCents ?? "10000"),
          pricingModel: product.pricingModel === "subscription" ? "subscription" : "one_time",
          deliveryCsv: (product.deliveryModes || []).includes("csv_download"),
          deliveryJson: (product.deliveryModes || []).includes("json_download"),
          deliveryApi: (product.deliveryModes || []).includes("api"),
          licenceName: product.licenceName || "",
          buyerPermissions:
            product.buyerPermissions ||
            "CSV/JSON download and/or API under listed licence after purchase.",
        });
      }
    }
  }

  async function adminAction(id: string, action: string) {
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/admin/datasets/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ action, reason: adminReason }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    const ds = json.dataset as { status: string; statusReason?: string };
    setMessage(`Admin ${action} → ${ds.status}. ${ds.statusReason || ""}`);
    void refreshAdmin();
  }

  async function tryPurchase(id: string) {
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${id}/purchase`, {
      method: "POST",
      body: JSON.stringify({ termsAccepted: true }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage(String(json.message || "Purchase completed — download & Data API unlocked."));
  }

  async function tryDownload(id: string) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/noro-data/marketplace/datasets/${id}/download`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format: "csv" }),
    });
    setBusy(false);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(String((json as { message?: string; code?: string }).message || (json as { code?: string }).code || res.status));
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${id}_processed.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage("Download started (processed CSV).");
  }

  async function fileComplaint(id: string) {
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${id}/complaint`, {
      method: "POST",
      body: JSON.stringify({
        reason: "Buyer complaint: listing may lack redistribution rights (test)",
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage("Complaint recorded for admin review (listing not auto-removed).");
  }

  const role = String(profile?.role || form.role);
  const ds = detail?.dataset as Record<string, unknown> | undefined;
  const pipeline = detail?.pipeline as
    | {
        version: number;
        originalRowCount: number;
        processedRowCount: number;
        duplicatesRemoved: number;
        enrichmentAdded: number;
        ownerDecision: string;
        agents: Array<{ name: string; summary: string; findings: string[] }>;
        notes: string[];
      }
    | undefined;
  const product = detail?.product as Record<string, unknown> | undefined;
  const revenueShare = detail?.revenueShare as Record<string, unknown> | undefined;
  const audit = (detail?.audit as Array<Record<string, unknown>>) || [];

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-10 text-white">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.16em] text-[#7C5CFF]">N0RO Data Marketplace</p>
        <h1 className="text-3xl font-semibold">Data owner → agents → product</h1>
        <p className="max-w-2xl text-sm text-[#A8AABC]">
          Private storage, 6-agent Clean·Match·Enrich·Score·Audit pipeline, owner quality accept, then
          publish only after quality + rights. Live payments stay disabled. Signed in as{" "}
          {snap?.account.email}.
        </p>
        <ol className="mt-3 max-w-2xl list-decimal space-y-1 pl-5 text-xs text-[#6E7281]">
          {FLOW_STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="text-sm text-[#6E7281]">
          Spec:{" "}
          <Link href="/company-data" className="text-[#7C5CFF] hover:text-white">
            Company Data
          </Link>
          {" · "}
          revenue example $100 → owner $85 / N0RO $15 (not final).
        </p>
      </header>

      {!booted && (
        <NdButton disabled={busy} onClick={() => void bootstrap()}>
          Load marketplace data
        </NdButton>
      )}

      <nav className="flex flex-wrap gap-2">
        {(["profile", "seller", "buyer", "admin"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() =>
              void selectTab(t).then(() => {
                if (!booted) setBooted(true);
              })
            }
            className={`rounded-md border px-4 py-2 text-sm capitalize ${
              tab === t ? "border-[#7C5CFF] bg-white/10" : "border-white/10 text-[#A8AABC]"
            }`}
          >
            {t}
          </button>
        ))}
      </nav>

      {message && <p className="text-sm text-[#00C853]">{message}</p>}
      {error && (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      )}

      {tab === "profile" && (
        <section className="space-y-4 rounded-xl border border-white/10 bg-[#12141C] p-6">
          <h2 className="text-xl font-semibold">1 · Marketplace account</h2>
          <p className="text-sm text-[#A8AABC]">
            Current role: {role}. Verification: {String(profile?.verificationStatus || "UNVERIFIED")}.
            Choose <strong>seller</strong> to upload datasets.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Role
              <select
                className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="seller">seller (data owner)</option>
                <option value="buyer">buyer</option>
              </select>
            </label>
            {(
              [
                ["displayName", "Display name"],
                ["organization", "Organization"],
                ["country", "Country"],
                ["businessContact", "Business contact"],
                ["website", "Website"],
                ["businessType", "Business type"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-sm">
                {label}
                <NdInput
                  className="mt-1"
                  value={String(form[key])}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <NdButton disabled={busy} onClick={() => void saveProfile()}>
            Save profile
          </NdButton>
        </section>
      )}

      {tab === "seller" && (
        <section className="space-y-6">
          <div className="rounded-xl border border-white/10 bg-[#12141C] p-6">
            <h2 className="text-xl font-semibold">1 · Create dataset (owner intake)</h2>
            <p className="mt-1 text-sm text-[#A8AABC]">
              Name, what it represents, origin, share/sell rights, licence. Then upload CSV / JSON /
              Excel (.xlsx) or connect a public HTTPS API feed.
            </p>
            <div className="mt-4 grid gap-3">
              <NdInput
                placeholder="Dataset name"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <textarea
                className="min-h-20 rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm"
                placeholder="What it represents (chno katmattel)"
                value={draft.represents}
                onChange={(e) => setDraft({ ...draft, represents: e.target.value })}
              />
              <NdInput
                placeholder="Origin / source (mnin jat)"
                value={draft.origin}
                onChange={(e) => setDraft({ ...draft, origin: e.target.value })}
              />
              <NdInput
                placeholder="Licence name"
                value={draft.licenceName}
                onChange={(e) => setDraft({ ...draft, licenceName: e.target.value })}
              />
              <NdInput
                placeholder="Proposed price (cents) — example $100 = 10000"
                value={draft.proposedPriceCents}
                onChange={(e) => setDraft({ ...draft, proposedPriceCents: e.target.value })}
              />
              <label className="flex items-center gap-2 text-sm text-[#A8AABC]">
                <input
                  type="checkbox"
                  checked={draft.hasShareSellRights}
                  onChange={(e) => setDraft({ ...draft, hasShareSellRights: e.target.checked })}
                />
                I have the right to share and sell this data (pending formal attestation)
              </label>
              <label className="flex items-center gap-2 text-sm text-[#6E7281]">
                <input
                  type="checkbox"
                  checked={draft.apiConnectionRequested}
                  onChange={(e) => setDraft({ ...draft, apiConnectionRequested: e.target.checked })}
                />
                I will also connect an API data source after create
              </label>
              <NdButton disabled={busy} onClick={() => void createDataset()}>
                Create dataset draft
              </NdButton>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#12141C] p-6">
            <h2 className="text-xl font-semibold">Inventory</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {datasets.map((d) => (
                <li
                  key={String(d.id)}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 py-2"
                >
                  <button
                    type="button"
                    className="text-left hover:text-[#7C5CFF]"
                    onClick={() => void loadDetail(String(d.id))}
                  >
                    <span className="font-medium">{String(d.title)}</span>
                    <span className="ml-2 text-[#6E7281]">
                      {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                    </span>
                    {d.coverageSummary ? (
                      <span className="mt-1 block text-xs text-[#A8AABC]">{String(d.coverageSummary)}</span>
                    ) : null}
                    {d.statusReason ? (
                      <span className="mt-1 block text-xs text-[#A8AABC]">{String(d.statusReason)}</span>
                    ) : null}
                  </button>
                </li>
              ))}
              {!datasets.length && <li className="text-[#6E7281]">No datasets yet.</li>}
            </ul>
          </div>

          {selectedId && (
            <div className="space-y-6 rounded-xl border border-white/10 bg-[#12141C] p-6">
              <h2 className="text-xl font-semibold">2–5 · Pipeline & product · {selectedId}</h2>
              <p className="text-sm text-[#A8AABC]">
                Upload stays private. Formats: CSV / JSON / Excel .xlsx (max 25MB), or HTTPS API
                source. Original + processed versions kept with modification log.
              </p>
              {ds?.statusReason ? (
                <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
                  {String(ds.statusReason)}
                </p>
              ) : null}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#F8F9FB]">2 · Import → private storage</h3>
                <input
                  className="mt-2 block w-full text-sm"
                  type="file"
                  accept=".csv,.json,.xlsx,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadCsv(f);
                  }}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <NdInput
                    placeholder="API source URL (https://…)"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                  />
                  <NdInput
                    placeholder="Optional bearer token"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                  />
                </div>
                <NdButton disabled={busy || !apiUrl.trim()} variant="secondary" onClick={() => void connectApiSource()}>
                  Connect API source & run pipeline
                </NdButton>
              </div>

              {pipeline && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#F8F9FB]">
                    3 · Agents · v{pipeline.version}: {pipeline.originalRowCount} →{" "}
                    {pipeline.processedRowCount} (−{pipeline.duplicatesRemoved} dupes, +
                    {pipeline.enrichmentAdded} enrichments)
                  </h3>
                  <ul className="space-y-2 text-xs text-[#A8AABC]">
                    {pipeline.agents.map((a) => (
                      <li key={a.name} className="rounded-md border border-white/10 px-3 py-2">
                        <div className="font-medium text-[#F8F9FB]">{a.name}</div>
                        <div>{a.summary}</div>
                        <div className="mt-1 text-[#6E7281]">{a.findings.slice(0, 2).join(" · ")}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {pipeline && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#F8F9FB]">
                    4 · Quality report · owner decision: {pipeline.ownerDecision}
                  </h3>
                  <p className="text-sm text-[#A8AABC]">
                    Remaining {pipeline.processedRowCount} · removed {pipeline.duplicatesRemoved}{" "}
                    duplicates · enrichment {pipeline.enrichmentAdded}. Accept or send back to
                    processing.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <NdButton disabled={busy} onClick={() => void ownerQuality("accept")}>
                      Accept quality
                    </NdButton>
                    <NdButton
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void ownerQuality("reprocess")}
                    >
                      Send back to processing
                    </NdButton>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#F8F9FB]">5 · Product listing</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  <NdInput
                    placeholder="Price (cents)"
                    value={productForm.priceCents}
                    onChange={(e) => setProductForm({ ...productForm, priceCents: e.target.value })}
                  />
                  <select
                    className="rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm"
                    value={productForm.pricingModel}
                    onChange={(e) =>
                      setProductForm({ ...productForm, pricingModel: e.target.value })
                    }
                  >
                    <option value="one_time">One-time sale</option>
                    <option value="subscription">Subscription</option>
                  </select>
                  <NdInput
                    placeholder="Licence"
                    value={productForm.licenceName}
                    onChange={(e) => setProductForm({ ...productForm, licenceName: e.target.value })}
                  />
                  <NdInput
                    placeholder="Buyer permissions"
                    value={productForm.buyerPermissions}
                    onChange={(e) =>
                      setProductForm({ ...productForm, buyerPermissions: e.target.value })
                    }
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-sm text-[#A8AABC]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={productForm.deliveryCsv}
                      onChange={(e) =>
                        setProductForm({ ...productForm, deliveryCsv: e.target.checked })
                      }
                    />
                    CSV download
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={productForm.deliveryJson}
                      onChange={(e) =>
                        setProductForm({ ...productForm, deliveryJson: e.target.checked })
                      }
                    />
                    JSON download
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={productForm.deliveryApi}
                      onChange={(e) =>
                        setProductForm({ ...productForm, deliveryApi: e.target.checked })
                      }
                    />
                    API access
                  </label>
                </div>
                <NdButton disabled={busy} onClick={() => void saveProduct()}>
                  Save product listing
                </NdButton>
                {product ? (
                  <p className="text-xs text-[#6E7281]">
                    Revenue example: owner {String(product.ownerShareBps)} bps / N0RO{" "}
                    {String(product.commissionBps)} bps · acceptedQuality=
                    {String(product.ownerAcceptedQuality)}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#F8F9FB]">Rights attestation (human gate)</h3>
                <p className="text-xs text-[#6E7281]">
                  AI cannot alone decide legal sellability. Formal attestation + admin review required
                  before publish.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <NdInput
                    placeholder="Source name"
                    value={rightsForm.sourceName}
                    onChange={(e) => setRightsForm({ ...rightsForm, sourceName: e.target.value })}
                  />
                  <NdInput
                    placeholder="Licence"
                    value={rightsForm.licenceName}
                    onChange={(e) => setRightsForm({ ...rightsForm, licenceName: e.target.value })}
                  />
                  <NdInput
                    placeholder="Ownership authority"
                    value={rightsForm.ownershipAuthority}
                    onChange={(e) =>
                      setRightsForm({ ...rightsForm, ownershipAuthority: e.target.value })
                    }
                  />
                  <label className="flex items-center gap-2 text-sm text-[#A8AABC]">
                    <input
                      type="checkbox"
                      checked={rightsForm.containsPersonalData}
                      onChange={(e) =>
                        setRightsForm({ ...rightsForm, containsPersonalData: e.target.checked })
                      }
                    />
                    Contains personal data
                  </label>
                </div>
                <NdButton disabled={busy} variant="secondary" onClick={() => void submitRights()}>
                  Submit rights attestation
                </NdButton>
              </div>

              {revenueShare && (
                <p className="text-xs text-[#6E7281]">
                  Split example: ${String(revenueShare.exampleSaleUsd)} → owner $
                  {String(revenueShare.ownerUsd)} / N0RO ${String(revenueShare.noroUsd)}.{" "}
                  {String(revenueShare.apiSubscriptionRule)}
                </p>
              )}

              {detail && (
                <pre className="max-h-64 overflow-auto rounded-lg bg-black/40 p-3 text-xs text-[#D4D7E3]">
                  {JSON.stringify(
                    {
                      dataset: {
                        status: ds?.status,
                        qualityStatus: ds?.qualityStatus,
                        legalStatus: ds?.legalStatus,
                        coverageSummary: ds?.coverageSummary,
                        statusReason: ds?.statusReason,
                      },
                      pipeline: pipeline
                        ? {
                            version: pipeline.version,
                            ownerDecision: pipeline.ownerDecision,
                            originalRowCount: pipeline.originalRowCount,
                            processedRowCount: pipeline.processedRowCount,
                          }
                        : null,
                      product,
                      quality: detail.quality
                        ? {
                            score: (detail.quality as { score: number }).score,
                            status: (detail.quality as { status: string }).status,
                          }
                        : null,
                      audit: audit.slice(-6),
                    },
                    null,
                    2,
                  )}
                </pre>
              )}
            </div>
          )}
        </section>
      )}

      {tab === "buyer" && (
        <section className="rounded-xl border border-white/10 bg-[#12141C] p-6">
          <h2 className="text-xl font-semibold">Buyer catalog</h2>
          <p className="mt-2 text-sm text-[#A8AABC]">
            Published listings. Ledger purchase unlocks CSV/JSON download and Data API records
            at /api/noro-data/marketplace/v1/datasets/[id]/records. Client A download · Client B/C API
            under licence after purchase.
          </p>
          <ul className="mt-4 space-y-4">
            {catalog.map((l) => (
              <li key={String(l.id)} className="border-b border-white/5 pb-4">
                <h3 className="text-lg font-medium">{String(l.title)}</h3>
                <p className="text-sm text-[#A8AABC]">{String(l.description)}</p>
                <p className="mt-2 text-xs text-[#6E7281]">
                  {String(l.coverageSummary)} · attribution: {String(l.attributionNotice || "n/a")}
                </p>
                {l.product ? (
                  <p className="mt-1 text-xs text-[#6E7281]">
                    {(l.product as { pricingModel: string }).pricingModel} ·{" "}
                    {((l.product as { deliveryModes: string[] }).deliveryModes || []).join(", ")} ·
                    licence {(l.product as { licenceName: string }).licenceName}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <NdButton disabled={busy} onClick={() => void tryPurchase(String(l.id))}>
                    Buy (ledger)
                  </NdButton>
                  <NdButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void tryDownload(String(l.id))}
                  >
                    Download CSV
                  </NdButton>
                  <NdButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void fileComplaint(String(l.id))}
                  >
                    File complaint
                  </NdButton>
                </div>
              </li>
            ))}
            {!catalog.length && <li className="text-[#6E7281]">No published datasets yet.</li>}
          </ul>
        </section>
      )}

      {tab === "admin" && (
        <section className="space-y-4 rounded-xl border border-white/10 bg-[#12141C] p-6">
          <h2 className="text-xl font-semibold">Review queue (Quality & Rights Gate)</h2>
          <p className="text-sm text-[#A8AABC]">
            Legal approve and quality WARN acceptance are separate. AI never auto-approves legal
            sellability. Publish only when both gates pass.
          </p>
          <label className="block text-sm">
            Decision reason (required, ≥8 chars)
            <NdInput
              className="mt-1"
              value={adminReason}
              onChange={(e) => setAdminReason(e.target.value)}
            />
          </label>
          <ul className="mt-4 space-y-3 text-sm">
            {queue.map((d) => (
              <li key={String(d.id)} className="rounded-md border border-white/10 p-3">
                <div className="font-medium">{String(d.title)}</div>
                <div className="text-[#6E7281]">
                  {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                </div>
                {d.statusReason ? (
                  <div className="mt-1 text-xs text-[#A8AABC]">{String(d.statusReason)}</div>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      "approve",
                      "accept_quality_warn",
                      "request_evidence",
                      "reject",
                      "publish",
                      "suspend",
                      "takedown",
                      "unpublish",
                    ] as const
                  ).map((a) => (
                    <NdButton
                      key={a}
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void adminAction(String(d.id), a)}
                    >
                      {a}
                    </NdButton>
                  ))}
                </div>
              </li>
            ))}
            {!queue.length && <li className="text-[#6E7281]">Queue empty or admin access denied.</li>}
          </ul>
        </section>
      )}
    </div>
  );
}

export function MarketplaceDashboard() {
  return (
    <AuthGate returnPath="/data/marketplace">
      <MarketplaceInner />
    </AuthGate>
  );
}
