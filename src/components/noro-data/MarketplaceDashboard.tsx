"use client";

import { useCallback, useEffect, useState, type DragEvent } from "react";
import Link from "next/link";
import { AuthGate } from "./AuthGate";
import { NdBadge, NdButton, NdInput } from "./ui";
import { useNoroSession } from "./session";

type Tab = "sell" | "buy" | "admin" | "account";
type SellerStep = 1 | 2 | 3 | 4 | 5;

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

function friendlyError(json: Record<string, unknown>, fallback = "Something went wrong") {
  const code = String(json.code || "");
  if (code === "profile_required") {
    return "Finish your marketplace account first, then continue.";
  }
  if (code === "unauthorized") return "Your session expired. Refresh and sign in again.";
  if (code === "forbidden") return "Your marketplace role cannot do that yet.";
  if (code === "seller_not_approved") {
    return "Your seller account is awaiting N0RO approval. You can save your profile, but uploads stay locked until an admin verifies you.";
  }
  if (code === "seller_uploads_closed") {
    return "Seller uploads are closed right now. Ask N0RO for an invite.";
  }
  if (code === "withdraw_required") {
    return "Withdraw the published listing before deleting private files.";
  }
  if (code === "seller_dataset_quota" || code === "seller_storage_quota" || code === "rate_limited") {
    return String(json.message || "Quota or rate limit reached. Try again later or remove unused datasets.");
  }
  return String(json.message || code || fallback);
}

function dollarsFromCents(cents: string) {
  const n = Number(cents);
  if (!Number.isFinite(n)) return "";
  return (n / 100).toFixed(2);
}

function centsFromDollars(dollars: string) {
  const n = Number(dollars);
  if (!Number.isFinite(n) || n < 0) return "0";
  return String(Math.round(n * 100));
}

const SELLER_STEPS: Array<{ id: SellerStep; title: string; blurb: string }> = [
  { id: 1, title: "Describe dataset", blurb: "Name, meaning, origin, and licence" },
  { id: 2, title: "Import data", blurb: "CSV, JSON, Excel, or HTTPS API" },
  { id: 3, title: "Agent pipeline", blurb: "Inspect → clean → match → enrich → gate" },
  { id: 4, title: "Quality decision", blurb: "Accept the report or send it back" },
  { id: 5, title: "List & rights", blurb: "Price, delivery, attestation, publish gates" },
];

function MarketplaceInner() {
  const { snap } = useNoroSession();
  const [tab, setTab] = useState<Tab>("account");
  const [sellerStep, setSellerStep] = useState<SellerStep>(1);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [datasets, setDatasets] = useState<Array<Record<string, unknown>>>([]);
  const [catalog, setCatalog] = useState<Array<Record<string, unknown>>>([]);
  const [queue, setQueue] = useState<Array<Record<string, unknown>>>([]);
  const [sellerProfiles, setSellerProfiles] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [adminReason, setAdminReason] = useState("Reviewed with documented rationale");
  const [priceDollars, setPriceDollars] = useState("100.00");
  const [sellerApproval, setSellerApproval] = useState<{
    approved: boolean;
    code?: string;
    message?: string;
  } | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState("Seller requested withdrawal of this listing");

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
    apiConnectionRequested: false,
  });
  const [productForm, setProductForm] = useState({
    pricingModel: "one_time",
    deliveryCsv: true,
    deliveryJson: true,
    deliveryApi: true,
    licenceName: "",
    buyerPermissions: "Download and/or API access under the listed licence after purchase.",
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
    if (json.ok) {
      const p = (json.profile as Record<string, unknown>) ?? null;
      setProfile(p);
      if (p) {
        setForm({
          role: String(p.role || "seller"),
          displayName: String(p.displayName || ""),
          organization: String(p.organization || ""),
          country: String(p.country || ""),
          businessContact: String(p.businessContact || ""),
          website: String(p.website || ""),
          businessType: String(p.businessType || "data_provider"),
        });
      }
    }
  }, []);

  const refreshSeller = useCallback(async () => {
    const { res, json } = await api("/api/noro-data/marketplace/seller/datasets");
    if (res.ok && json.ok) {
      setDatasets((json.datasets as Array<Record<string, unknown>>) || []);
      const approval = json.sellerApproval as
        | { approved: boolean; code?: string; message?: string }
        | undefined;
      setSellerApproval(approval ?? null);
    } else if (json.code === "profile_required") {
      setDatasets([]);
      setSellerApproval(null);
    }
  }, []);

  async function lifecycle(action: "withdraw" | "delete" | "resubmit") {
    if (!selectedId) {
      setError("Select a dataset first.");
      return;
    }
    if (!lifecycleReason.trim() || lifecycleReason.trim().length < 8) {
      setError("Provide a reason (at least 8 characters) for this lifecycle action.");
      return;
    }
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${selectedId}/lifecycle`, {
      method: "POST",
      body: JSON.stringify({ action, reason: lifecycleReason }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    if (action === "resubmit") {
      setMessage("Ready to re-import on the same dataset (no duplicate listing).");
      setSellerStep(2);
      await refreshSeller();
      return;
    }
    setMessage(action === "withdraw" ? "Listing withdrawn from catalog." : "Dataset deleted and private files removed.");
    setSelectedId(null);
    setDetail(null);
    await refreshSeller();
  }

  async function verifySeller(accountId: string, status: "VERIFIED" | "REJECTED" | "PENDING") {
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/admin/sellers/${accountId}`, {
      method: "POST",
      body: JSON.stringify({ status, reason: adminReason }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>, "Seller verification failed"));
      return;
    }
    setMessage(`Seller ${accountId.slice(0, 12)}… → ${status}`);
    await refreshAdmin();
  }

  const refreshCatalog = useCallback(async () => {
    const { res, json } = await api("/api/noro-data/marketplace/catalog");
    if (res.ok && json.ok) {
      setCatalog((json.listings as Array<Record<string, unknown>>) || []);
      return;
    }
    setCatalog([]);
    setError(friendlyError(json as Record<string, unknown>, "Could not load catalog"));
  }, []);

  const refreshAdmin = useCallback(async () => {
    const { res, json } = await api("/api/noro-data/marketplace/admin/queue");
    if (res.ok && json.ok) {
      setQueue((json.queue as Array<Record<string, unknown>>) || []);
      setSellerProfiles(
        ((json.profiles as Array<Record<string, unknown>>) || []).filter(
          (p) => String(p.role) === "seller",
        ),
      );
    } else {
      setQueue([]);
      setSellerProfiles([]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await Promise.all([refreshProfile(), refreshCatalog()]);
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshProfile, refreshCatalog]);

  async function selectTab(next: Tab) {
    setError(null);
    setMessage(null);
    if (!profile && next !== "account") {
      setTab("account");
      setError("Create your marketplace account before opening Sell, Buy, or Admin.");
      return;
    }
    setTab(next);
    if (next === "sell") await refreshSeller();
    if (next === "admin") await refreshAdmin();
    if (next === "buy") await refreshCatalog();
    if (next === "account") await refreshProfile();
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
      setError(friendlyError(json as Record<string, unknown>, "Could not save account"));
      return;
    }
    const p = json.profile as Record<string, unknown>;
    setProfile(p);
    setMessage("Marketplace account saved.");
    if (String(p.role) === "seller") {
      setTab("sell");
      setSellerStep(1);
      await refreshSeller();
    } else if (String(p.role) === "buyer") {
      setTab("buy");
      await refreshCatalog();
    }
  }

  async function createDataset() {
    if (!draft.title.trim() || !draft.represents.trim() || !draft.origin.trim()) {
      setError("Dataset name, description, and origin are required.");
      return;
    }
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
        proposedPriceCents: Number(centsFromDollars(priceDollars)) || null,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    const id = (json.dataset as { id: string }).id;
    setMessage("Dataset draft created. Import a file or connect an API source.");
    setSelectedId(id);
    setRightsForm((r) => ({
      ...r,
      sourceName: draft.origin || r.sourceName,
      licenceName: draft.licenceName || r.licenceName,
      ownershipAuthority: form.organization || r.ownershipAuthority,
    }));
    setProductForm((p) => ({ ...p, licenceName: draft.licenceName || p.licenceName }));
    setSellerStep(2);
    await refreshSeller();
  }

  async function uploadFile(file: File) {
    if (!selectedId) {
      setError("Create a dataset draft before importing.");
      return;
    }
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
      setError(friendlyError(json as Record<string, unknown>, "Import failed"));
      return;
    }
    const pipe = json.pipeline as
      | { originalRowCount: number; processedRowCount: number; version: number }
      | undefined;
    setMessage(
      pipe
        ? `Pipeline v${pipe.version} finished: ${pipe.originalRowCount.toLocaleString()} → ${pipe.processedRowCount.toLocaleString()} rows.`
        : "Import finished.",
    );
    setDetail(json as Record<string, unknown>);
    setSellerStep(3);
    await refreshSeller();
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
      setError(friendlyError(json as Record<string, unknown>, "API import failed"));
      return;
    }
    setMessage("API source imported and processed.");
    setDetail(json as Record<string, unknown>);
    setSellerStep(3);
    await refreshSeller();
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
        licenceName: rightsForm.licenceName || draft.licenceName || "Commercial licence",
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
        notes: "Submitted via marketplace seller workspace",
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    setMessage("Rights attestation submitted for human review.");
    await loadDetail(selectedId);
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
          reason:
            decision === "reprocess" ? "Owner requested another processing pass" : undefined,
        }),
      },
    );
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    setMessage(decision === "accept" ? "Quality report accepted." : "Sent back for reprocessing. Import again.");
    if (decision === "accept") setSellerStep(5);
    else setSellerStep(2);
    await loadDetail(selectedId);
    await refreshSeller();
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
        priceCents: Number(centsFromDollars(priceDollars)) || null,
        pricingModel: productForm.pricingModel,
        deliveryModes,
        licenceName: productForm.licenceName || draft.licenceName,
        buyerPermissions: productForm.buyerPermissions,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    setMessage("Product listing saved. Publish still requires quality and rights approval.");
    await loadDetail(selectedId);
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
        if (product.priceCents != null) setPriceDollars(dollarsFromCents(String(product.priceCents)));
        setProductForm({
          pricingModel: product.pricingModel === "subscription" ? "subscription" : "one_time",
          deliveryCsv: (product.deliveryModes || []).includes("csv_download"),
          deliveryJson: (product.deliveryModes || []).includes("json_download"),
          deliveryApi: (product.deliveryModes || []).includes("api"),
          licenceName: product.licenceName || "",
          buyerPermissions:
            product.buyerPermissions ||
            "Download and/or API access under the listed licence after purchase.",
        });
      }
      const pipe = json.pipeline as { ownerDecision?: string } | undefined;
      if (pipe?.ownerDecision === "ACCEPTED") setSellerStep(5);
      else if (pipe) setSellerStep(4);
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
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    const ds = json.dataset as { status: string; statusReason?: string };
    setMessage(`Admin ${action} → ${ds.status}`);
    await refreshAdmin();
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
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    const checkoutUrl =
      typeof json.checkoutUrl === "string"
        ? json.checkoutUrl
        : typeof (json.purchase as { checkoutUrl?: unknown } | undefined)?.checkoutUrl === "string"
          ? ((json.purchase as { checkoutUrl: string }).checkoutUrl)
          : null;
    if (checkoutUrl) {
      setMessage("Redirecting to Stripe test Checkout…");
      window.location.assign(checkoutUrl);
      return;
    }
    setMessage(
      typeof json.message === "string"
        ? json.message
        : "Purchase completed. Download and Data API are unlocked for this dataset.",
    );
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
      setError(friendlyError(json as Record<string, unknown>, "Download failed"));
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${id}_processed.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage("Download started.");
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  }

  const hasProfile = Boolean(profile);
  const pipeline = detail?.pipeline as
    | {
        version: number;
        originalRowCount: number;
        processedRowCount: number;
        duplicatesRemoved: number;
        enrichmentAdded: number;
        ownerDecision: string;
        agents: Array<{ name: string; summary: string; findings: string[] }>;
      }
    | undefined;
  const ds = detail?.dataset as Record<string, unknown> | undefined;

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-16 text-sm text-[#A8AABC]">
        Loading marketplace workspace…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-10 text-white">
      <header className="space-y-3 border-b border-white/10 pb-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9B8CFF]">
          N0RO Data Marketplace
        </p>
        <h1 className="text-[2rem] font-semibold tracking-[-0.03em] sm:text-[2.35rem]">
          Sell clean data products
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#A8AABC]">
          Private storage, a six-agent Clean · Match · Enrich · Score · Audit pipeline, owner quality
          review, then publish only after quality and rights approval. Signed in as{" "}
          <span className="text-[#F8F9FB]">{snap?.account.email}</span>.
        </p>
        <p className="text-sm text-[#6E7281]">
          Revenue example (not final): $100 sale → owner $85 / N0RO $15.{" "}
          <Link href="/company-data" className="text-[#9B8CFF] hover:text-white">
            Company Data
          </Link>
        </p>
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Marketplace sections">
        {(
          [
            ["account", "Account"],
            ["sell", "Sell"],
            ["buy", "Buy"],
            ["admin", "Admin"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => void selectTab(key)}
            className={`rounded-lg border px-4 py-2 text-sm transition-colors ${
              tab === key
                ? "border-[#7C5CFF] bg-[#7C5CFF]/15 text-white"
                : "border-white/10 text-[#A8AABC] hover:border-white/25 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {message ? (
        <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-100" role="alert">
          {error}
        </p>
      ) : null}

      {tab === "account" && (
        <section className="space-y-5 rounded-2xl border border-white/10 bg-[#12141C] p-6 sm:p-8">
          <div>
            <h2 className="text-xl font-semibold">Marketplace account</h2>
            <p className="mt-1 text-sm text-[#A8AABC]">
              {hasProfile
                ? `Role: ${String(profile?.role)} · Verification: ${String(profile?.verificationStatus || "UNVERIFIED")}`
                : "Create your seller or buyer profile to continue. This takes under a minute."}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-[#D4D7E3]">
              I want to
              <select
                className="mt-1.5 h-12 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="seller">Sell datasets</option>
                <option value="buyer">Buy datasets</option>
              </select>
            </label>
            {(
              [
                ["displayName", "Display name", "Alex Rivera"],
                ["organization", "Organization", "Acme Data Co"],
                ["country", "Country", "United States"],
                ["businessContact", "Business email", "you@company.com"],
                ["website", "Website (optional)", "https://"],
                ["businessType", "Business type", "data_provider"],
              ] as const
            ).map(([key, label, placeholder]) => (
              <label key={key} className="text-sm text-[#D4D7E3]">
                {label}
                <NdInput
                  className="mt-1.5"
                  placeholder={placeholder}
                  value={String(form[key])}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <NdButton disabled={busy} onClick={() => void saveProfile()}>
            {hasProfile ? "Update account" : "Create account & continue"}
          </NdButton>
        </section>
      )}

      {tab === "sell" && (
        <section className="space-y-6">
          {sellerApproval && !sellerApproval.approved ? (
            <p className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-50" role="status">
              {sellerApproval.message ||
                "Seller uploads locked until an administrator verifies your account."}
            </p>
          ) : null}
          <ol className="grid gap-2 sm:grid-cols-5">
            {SELLER_STEPS.map((step) => {
              const active = sellerStep === step.id;
              const done = sellerStep > step.id;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => setSellerStep(step.id)}
                    className={`w-full rounded-xl border px-3 py-3 text-left transition-colors ${
                      active
                        ? "border-[#7C5CFF] bg-[#7C5CFF]/12"
                        : done
                          ? "border-emerald-500/30 bg-emerald-500/5"
                          : "border-white/10 bg-[#12141C]"
                    }`}
                  >
                    <div className="text-[11px] uppercase tracking-[0.14em] text-[#6E7281]">
                      Step {step.id}
                    </div>
                    <div className="mt-1 text-sm font-medium text-[#F8F9FB]">{step.title}</div>
                    <div className="mt-0.5 text-xs text-[#6E7281]">{step.blurb}</div>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="rounded-2xl border border-white/10 bg-[#12141C] p-6 sm:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Your inventory</h2>
              {selectedId ? <NdBadge tone="ok">Selected {selectedId.slice(0, 18)}…</NdBadge> : null}
            </div>
            <ul className="mb-8 space-y-2">
              {datasets.map((d) => (
                <li key={String(d.id)}>
                  <button
                    type="button"
                    onClick={() => void loadDetail(String(d.id))}
                    className={`w-full rounded-xl border px-4 py-3 text-left transition-colors ${
                      selectedId === d.id
                        ? "border-[#7C5CFF] bg-[#7C5CFF]/10"
                        : "border-white/10 hover:border-white/25"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{String(d.title)}</span>
                      <span className="text-xs text-[#6E7281]">
                        {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                      </span>
                    </div>
                    {String(d.status) === "SCANNING" ? (
                      <div className="mt-1 text-xs text-amber-200/90" role="status">
                        Processing in progress…
                      </div>
                    ) : null}
                    {d.coverageSummary ? (
                      <div className="mt-1 text-xs text-[#A8AABC]">{String(d.coverageSummary)}</div>
                    ) : null}
                  </button>
                </li>
              ))}
              {!datasets.length ? (
                <li className="text-sm text-[#6E7281]">No datasets yet. Start with step 1 below.</li>
              ) : null}
            </ul>

            {selectedId ? (
              <div className="mb-8 space-y-3 rounded-xl border border-white/10 p-4">
                <h3 className="text-sm font-medium text-[#F8F9FB]">Withdraw or delete</h3>
                <p className="text-xs text-[#6E7281]">
                  Withdraw removes a listing from the catalog and revokes buyer downloads. Delete
                  removes private files (published listings must be withdrawn first).
                </p>
                <NdInput
                  value={lifecycleReason}
                  onChange={(e) => setLifecycleReason(e.target.value)}
                  placeholder="Reason (required)"
                />
                <div className="flex flex-wrap gap-2">
                  <NdButton variant="secondary" disabled={busy} onClick={() => void lifecycle("withdraw")}>
                    Withdraw listing
                  </NdButton>
                  <NdButton variant="secondary" disabled={busy} onClick={() => void lifecycle("delete")}>
                    Delete dataset &amp; files
                  </NdButton>
                  <NdButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setLifecycleReason("Resubmitting after requested changes");
                      void lifecycle("resubmit");
                    }}
                  >
                    Resubmit after changes
                  </NdButton>
                </div>
                <p className="text-xs text-[#6E7281]">
                  Payouts are not yet available. Sales reports show ledger totals only.
                </p>
              </div>
            ) : null}

            {sellerStep === 1 && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">1 · Describe the dataset</h3>
                <p className="text-sm text-[#A8AABC]">
                  Tell buyers what this is, where it came from, and the licence you offer.
                </p>
                <div className="grid gap-3">
                  <NdInput
                    placeholder="Dataset name"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                  <textarea
                    className="min-h-28 rounded-xl border border-white/10 bg-black/30 px-3.5 py-3 text-sm text-white outline-none placeholder:text-[#6E7281] focus:border-[#7C5CFF]"
                    placeholder="What it represents"
                    value={draft.represents}
                    onChange={(e) => setDraft({ ...draft, represents: e.target.value })}
                  />
                  <NdInput
                    placeholder="Origin / source"
                    value={draft.origin}
                    onChange={(e) => setDraft({ ...draft, origin: e.target.value })}
                  />
                  <NdInput
                    placeholder="Licence name"
                    value={draft.licenceName}
                    onChange={(e) => setDraft({ ...draft, licenceName: e.target.value })}
                  />
                  <label className="text-sm text-[#D4D7E3]">
                    Proposed price (USD)
                    <NdInput
                      className="mt-1.5"
                      inputMode="decimal"
                      placeholder="100.00"
                      value={priceDollars}
                      onChange={(e) => setPriceDollars(e.target.value)}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#A8AABC]">
                    <input
                      type="checkbox"
                      checked={draft.hasShareSellRights}
                      onChange={(e) => setDraft({ ...draft, hasShareSellRights: e.target.checked })}
                    />
                    I have the right to share and sell this data (formal attestation comes later)
                  </label>
                </div>
                <NdButton disabled={busy} onClick={() => void createDataset()}>
                  Create draft & continue to import
                </NdButton>
              </div>
            )}

            {sellerStep === 2 && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">2 · Import into private storage</h3>
                <p className="text-sm text-[#A8AABC]">
                  CSV, JSON, or Excel (.xlsx), max 25MB. Or pull a public HTTPS JSON/CSV feed. Files
                  stay private until published.
                </p>
                {!selectedId ? (
                  <p className="text-sm text-amber-100">Create a draft in step 1 first.</p>
                ) : (
                  <>
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={onDrop}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center transition-colors ${
                        dragOver
                          ? "border-[#7C5CFF] bg-[#7C5CFF]/10"
                          : "border-white/20 bg-black/20 hover:border-white/40"
                      }`}
                    >
                      <span className="text-sm font-medium text-[#F8F9FB]">
                        Drop a file here, or click to browse
                      </span>
                      <span className="mt-1 text-xs text-[#6E7281]">.csv · .json · .xlsx</span>
                      <input
                        className="sr-only"
                        type="file"
                        accept=".csv,.json,.xlsx,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadFile(f);
                        }}
                      />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                      <NdInput
                        placeholder="HTTPS API URL"
                        value={apiUrl}
                        onChange={(e) => setApiUrl(e.target.value)}
                      />
                      <NdInput
                        placeholder="Optional bearer token"
                        value={apiToken}
                        onChange={(e) => setApiToken(e.target.value)}
                      />
                      <NdButton
                        disabled={busy || !apiUrl.trim()}
                        variant="secondary"
                        onClick={() => void connectApiSource()}
                      >
                        Connect API
                      </NdButton>
                    </div>
                  </>
                )}
              </div>
            )}

            {sellerStep === 3 && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">3 · Agent pipeline results</h3>
                {!pipeline ? (
                  <p className="text-sm text-[#A8AABC]">Import data in step 2 to run the agents.</p>
                ) : (
                  <>
                    <p className="text-sm text-[#A8AABC]">
                      Version {pipeline.version}: {pipeline.originalRowCount.toLocaleString()} →{" "}
                      {pipeline.processedRowCount.toLocaleString()} rows (−
                      {pipeline.duplicatesRemoved} duplicates, +{pipeline.enrichmentAdded}{" "}
                      enrichments). Original upload preserved.
                    </p>
                    <ul className="space-y-2">
                      {pipeline.agents.map((a) => (
                        <li key={a.name} className="rounded-xl border border-white/10 px-4 py-3">
                          <div className="text-sm font-medium text-[#F8F9FB]">{a.name}</div>
                          <div className="mt-1 text-xs text-[#A8AABC]">{a.summary}</div>
                          <div className="mt-1 text-xs text-[#6E7281]">
                            {a.findings.slice(0, 2).join(" · ")}
                          </div>
                        </li>
                      ))}
                    </ul>
                    <NdButton onClick={() => setSellerStep(4)}>Continue to quality decision</NdButton>
                  </>
                )}
              </div>
            )}

            {sellerStep === 4 && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">4 · Quality decision</h3>
                {pipeline ? (
                  <>
                    <p className="text-sm text-[#A8AABC]">
                      Remaining {pipeline.processedRowCount.toLocaleString()} · removed{" "}
                      {pipeline.duplicatesRemoved} duplicates · enrichment{" "}
                      {pipeline.enrichmentAdded}. Current decision:{" "}
                      <strong className="text-white">{pipeline.ownerDecision}</strong>
                    </p>
                    {ds?.statusReason ? (
                      <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-50">
                        {String(ds.statusReason)}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <NdButton disabled={busy} onClick={() => void ownerQuality("accept")}>
                        Accept quality report
                      </NdButton>
                      <NdButton
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void ownerQuality("reprocess")}
                      >
                        Send back to processing
                      </NdButton>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#A8AABC]">Run the pipeline first.</p>
                )}
              </div>
            )}

            {sellerStep === 5 && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold">5 · Product listing</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm text-[#D4D7E3]">
                      Price (USD)
                      <NdInput
                        className="mt-1.5"
                        value={priceDollars}
                        onChange={(e) => setPriceDollars(e.target.value)}
                      />
                    </label>
                    <label className="text-sm text-[#D4D7E3]">
                      Pricing model
                      <select
                        className="mt-1.5 h-12 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm"
                        value={productForm.pricingModel}
                        onChange={(e) =>
                          setProductForm({ ...productForm, pricingModel: e.target.value })
                        }
                      >
                        <option value="one_time">One-time sale</option>
                        <option value="subscription">Subscription</option>
                      </select>
                    </label>
                    <NdInput
                      placeholder="Licence"
                      value={productForm.licenceName}
                      onChange={(e) =>
                        setProductForm({ ...productForm, licenceName: e.target.value })
                      }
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
                    {(
                      [
                        ["deliveryCsv", "CSV download"],
                        ["deliveryJson", "JSON download"],
                        ["deliveryApi", "API access"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={productForm[key]}
                          onChange={(e) =>
                            setProductForm({ ...productForm, [key]: e.target.checked })
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  <NdButton disabled={busy} onClick={() => void saveProduct()}>
                    Save product listing
                  </NdButton>
                </div>

                <div className="space-y-3 border-t border-white/10 pt-6">
                  <h3 className="text-lg font-semibold">Rights attestation</h3>
                  <p className="text-sm text-[#A8AABC]">
                    AI cannot decide legal sellability alone. Submit attestation for human review.
                    Publish requires both quality and rights approval.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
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
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "buy" && (
        <section className="rounded-2xl border border-white/10 bg-[#12141C] p-6 sm:p-8">
          <h2 className="text-xl font-semibold">Catalog</h2>
          <p className="mt-2 text-sm text-[#A8AABC]">
            Published listings only. Purchase unlocks CSV/JSON download and the attributable Data API
            at /api/noro-data/marketplace/v1/datasets/[id]/records.
          </p>
          <ul className="mt-6 space-y-4">
            {catalog.map((l) => (
              <li key={String(l.id)} className="rounded-xl border border-white/10 p-4">
                <h3 className="text-lg font-medium">{String(l.title)}</h3>
                <p className="mt-1 text-sm text-[#A8AABC]">{String(l.description)}</p>
                <p className="mt-2 text-xs text-[#6E7281]">{String(l.coverageSummary)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <NdButton disabled={busy} onClick={() => void tryPurchase(String(l.id))}>
                    Purchase
                  </NdButton>
                  <NdButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void tryDownload(String(l.id))}
                  >
                    Download CSV
                  </NdButton>
                </div>
              </li>
            ))}
            {!catalog.length ? (
              <li className="text-sm text-[#6E7281]">No published datasets yet.</li>
            ) : null}
          </ul>
        </section>
      )}

      {tab === "admin" && (
        <section className="space-y-4 rounded-2xl border border-white/10 bg-[#12141C] p-6 sm:p-8">
          <h2 className="text-xl font-semibold">Review queue</h2>
          <p className="text-sm text-[#A8AABC]">
            Legal approval and quality WARN acceptance are separate. Publish only when both gates
            pass. Seller uploads require verification first.
          </p>
          <label className="block text-sm text-[#D4D7E3]">
            Decision reason (required, 8+ characters)
            <NdInput
              className="mt-1.5"
              value={adminReason}
              onChange={(e) => setAdminReason(e.target.value)}
            />
          </label>
          <div className="rounded-xl border border-white/10 p-4">
            <h3 className="text-sm font-medium">Seller verification</h3>
            <ul className="mt-3 space-y-3">
              {sellerProfiles.map((p) => (
                <li key={String(p.accountId)} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm">
                    <div className="font-medium">{String(p.displayName || p.organization)}</div>
                    <div className="text-xs text-[#6E7281]">
                      {String(p.accountId).slice(0, 16)}… · {String(p.verificationStatus)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(["VERIFIED", "PENDING", "REJECTED"] as const).map((status) => (
                      <NdButton
                        key={status}
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void verifySeller(String(p.accountId), status)}
                      >
                        {status}
                      </NdButton>
                    ))}
                  </div>
                </li>
              ))}
              {!sellerProfiles.length ? (
                <li className="text-sm text-[#6E7281]">No seller profiles yet.</li>
              ) : null}
            </ul>
          </div>
          <ul className="space-y-3">
            {queue.map((d) => (
              <li key={String(d.id)} className="rounded-xl border border-white/10 p-4">
                <div className="font-medium">{String(d.title)}</div>
                <div className="text-xs text-[#6E7281]">
                  {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(
                    [
                      "approve",
                      "accept_quality_warn",
                      "request_evidence",
                      "request_changes",
                      "reject",
                      "publish",
                      "suspend",
                      "unpublish",
                      "takedown",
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
            {!queue.length ? (
              <li className="text-sm text-[#6E7281]">Queue empty or admin access required.</li>
            ) : null}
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
