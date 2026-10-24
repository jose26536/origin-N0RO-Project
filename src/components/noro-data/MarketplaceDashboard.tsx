"use client";

import { useCallback, useEffect, useState, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { AuthGate } from "./AuthGate";
import { useNoroSession } from "./session";

type Tab = "sell" | "buy" | "admin" | "account";
type SellerStep = 1 | 2 | 3 | 4 | 5;
type BuyPane = "overview" | "discover" | "library";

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
  { id: 1, title: "Describe", blurb: "Name, origin, licence" },
  { id: 2, title: "Import", blurb: "File or HTTPS API" },
  { id: 3, title: "Pipeline", blurb: "Six-agent pass" },
  { id: 4, title: "Quality", blurb: "Accept or reprocess" },
  { id: 5, title: "List", blurb: "Price, rights, gates" },
];

const NAV: Array<{ id: Tab; label: string; hint: string }> = [
  { id: "account", label: "Account", hint: "01" },
  { id: "sell", label: "Sell", hint: "02" },
  { id: "buy", label: "Buy", hint: "03" },
  { id: "admin", label: "Admin", hint: "04" },
];

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`nx-mkt__field${className ? ` ${className}` : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function SellerStepHeader({
  step,
  title,
  blurb,
}: {
  step: SellerStep;
  title: string;
  blurb: string;
}) {
  const meta = SELLER_STEPS.find((s) => s.id === step);
  const progress = Math.round((step / SELLER_STEPS.length) * 100);
  return (
    <>
      <div className="nx-mkt__step-head">
        <div>
          <h2>{title}</h2>
          <p className="nx-mkt__lede">{blurb}</p>
        </div>
        <span className="nx-mkt__step-badge">
          Step 0{step} · {meta?.title ?? "Pipeline"}
        </span>
      </div>
      <div className="nx-mkt__pipeline" aria-hidden>
        <div className="nx-mkt__pipeline-bar">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
    </>
  );
}

function MarketplaceInner() {
  const { snap } = useNoroSession();
  const [tab, setTab] = useState<Tab>("account");
  const [buyPane, setBuyPane] = useState<BuyPane>("overview");
  const [sellerStep, setSellerStep] = useState<SellerStep>(1);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [datasets, setDatasets] = useState<Array<Record<string, unknown>>>([]);
  const [catalog, setCatalog] = useState<Array<Record<string, unknown>>>([]);
  const [queue, setQueue] = useState<Array<Record<string, unknown>>>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [adminReason, setAdminReason] = useState("Reviewed with documented rationale");
  const [priceDollars, setPriceDollars] = useState("100.00");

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
    if (res.ok && json.ok) setDatasets((json.datasets as Array<Record<string, unknown>>) || []);
    else if (json.code === "profile_required") setDatasets([]);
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

  const publishedCount = datasets.filter((d) => String(d.status) === "PUBLISHED").length;
  const inPipelineCount = datasets.filter((d) => {
    const s = String(d.status);
    return s && s !== "PUBLISHED" && s !== "DRAFT";
  }).length;

  const mast =
    tab === "account"
      ? {
          title: hasProfile ? "Marketplace account" : "Set up your account",
          lede: hasProfile
            ? "Keep seller or buyer identity accurate. Role and verification control what you can publish or purchase."
            : "One short profile unlocks Sell, Buy, and Admin. English only — under a minute.",
        }
      : tab === "sell"
        ? {
            title: "Seller workspace",
            lede: "Private storage → six-agent Clean · Match · Enrich · Score · Audit → owner quality → rights-gated publish.",
          }
        : tab === "buy"
          ? {
              title: "Catalog",
              lede: "Published listings only. Purchase unlocks CSV/JSON download and the attributable Data API.",
            }
          : {
              title: "Review queue",
              lede: "Legal approval and quality WARN acceptance are separate. Publish only when both gates pass.",
            };

  if (loading) {
    return (
      <div className="nx-mkt">
        <div className="nx-mkt__loading">Loading marketplace workspace…</div>
      </div>
    );
  }

  return (
    <div className="nx-mkt">
      <div className="nx-mkt__shell">
        <aside className="nx-mkt__rail">
          <div className="nx-mkt__brand">
            <span className="nx-mkt__brand-mark">N0RO</span>
            <div className="nx-mkt__brand-title">Marketplace</div>
            <p className="nx-mkt__brand-sub">
              Institutional data products with a gated agent pipeline.
            </p>
          </div>

          <nav className="nx-mkt__nav" aria-label="Marketplace sections">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                className="nx-mkt__nav-btn"
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => void selectTab(item.id)}
              >
                <span>{item.label}</span>
                <span className="nx-mkt__nav-hint">{item.hint}</span>
              </button>
            ))}
          </nav>

          <div className="nx-mkt__rail-meta">
            <strong>{snap?.account.email}</strong>
            {hasProfile ? (
              <>
                Role {String(profile?.role)} · {String(profile?.verificationStatus || "UNVERIFIED")}
              </>
            ) : (
              <>No marketplace profile yet</>
            )}
            <div style={{ marginTop: "0.65rem" }}>
              Example split $100 → owner $85 / N0RO $15.{" "}
              <Link href="/company-data" style={{ color: "var(--nx-mkt-accent)" }}>
                Company Data
              </Link>
            </div>
          </div>
        </aside>

        <main className="nx-mkt__main">
          <header className="nx-mkt__mast">
            <div>
              <h1>{mast.title}</h1>
              <p>{mast.lede}</p>
            </div>
            <div className="nx-mkt__mast-aside">
              <b>SESSION</b>
              {snap?.account.email}
            </div>
          </header>

          {(message || error) && (
            <div className="nx-mkt__banners">
              {message ? <p className="nx-mkt__banner nx-mkt__banner--ok">{message}</p> : null}
              {error ? (
                <p className="nx-mkt__banner nx-mkt__banner--err" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          )}

          {tab === "account" && (
            <div className="nx-mkt__body">
              <section className="nx-mkt__canvas">
                <h2>{hasProfile ? "Update profile" : "Create profile"}</h2>
                <p className="nx-mkt__lede">
                  {hasProfile
                    ? `Current role: ${String(profile?.role)}. Verification: ${String(profile?.verificationStatus || "UNVERIFIED")}.`
                    : "Choose how you will use the marketplace, then complete a short professional profile."}
                </p>
                <div className="nx-mkt__role-cards" role="group" aria-label="Marketplace intent">
                  <button
                    type="button"
                    className="nx-mkt__role-card"
                    aria-pressed={form.role === "seller"}
                    onClick={() => setForm({ ...form, role: "seller" })}
                  >
                    <strong>Sell datasets</strong>
                    <p>Private import, six-agent pipeline, rights attestation, and human approval before publish.</p>
                  </button>
                  <button
                    type="button"
                    className="nx-mkt__role-card"
                    aria-pressed={form.role === "buyer"}
                    onClick={() => setForm({ ...form, role: "buyer" })}
                  >
                    <strong>Buy datasets</strong>
                    <p>Browse published listings, purchase under licence, and access download or Data API entitlements.</p>
                  </button>
                </div>
                <div className="nx-mkt__fields nx-mkt__fields--2">
                  <Field label="Display name">
                    <input
                      className="nx-mkt__input"
                      placeholder="Alex Rivera"
                      value={form.displayName}
                      onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                    />
                  </Field>
                  <Field label="Organization">
                    <input
                      className="nx-mkt__input"
                      placeholder="Acme Data Co"
                      value={form.organization}
                      onChange={(e) => setForm({ ...form, organization: e.target.value })}
                    />
                  </Field>
                  <Field label="Country">
                    <input
                      className="nx-mkt__input"
                      placeholder="United States"
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                    />
                  </Field>
                  <Field label="Business email">
                    <input
                      className="nx-mkt__input"
                      placeholder="you@company.com"
                      value={form.businessContact}
                      onChange={(e) => setForm({ ...form, businessContact: e.target.value })}
                    />
                  </Field>
                  <Field label="Website (optional)">
                    <input
                      className="nx-mkt__input"
                      placeholder="https://"
                      value={form.website}
                      onChange={(e) => setForm({ ...form, website: e.target.value })}
                    />
                  </Field>
                  <Field label="Business type" className="sm:col-span-2">
                    <input
                      className="nx-mkt__input"
                      placeholder="data_provider"
                      value={form.businessType}
                      onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="nx-mkt__actions">
                  <button
                    type="button"
                    className="nx-mkt__btn nx-mkt__btn--primary"
                    disabled={busy}
                    onClick={() => void saveProfile()}
                  >
                    {hasProfile ? "Update account" : "Create account & continue"}
                  </button>
                </div>
              </section>
            </div>
          )}

          {tab === "sell" && (
            <div className="nx-mkt__body nx-mkt__body--split">
              <div className="nx-mkt__metrics" style={{ gridColumn: "1 / -1" }}>
                <div className="nx-mkt__metric">
                  <b>Inventory</b>
                  <strong>{datasets.length}</strong>
                  <span>Private datasets in your seller workspace</span>
                </div>
                <div className="nx-mkt__metric">
                  <b>Published</b>
                  <strong>{publishedCount}</strong>
                  <span>Live catalogue listings you operate</span>
                </div>
                <div className="nx-mkt__metric">
                  <b>In pipeline</b>
                  <strong>{inPipelineCount}</strong>
                  <span>Import, quality, or rights review in progress</span>
                </div>
              </div>
              <aside>
                <p className="nx-mkt__section-label">Inventory</p>
                <div className="nx-mkt__inventory">
                  {datasets.map((d) => (
                    <button
                      key={String(d.id)}
                      type="button"
                      className="nx-mkt__inv-item"
                      aria-current={selectedId === d.id ? "true" : undefined}
                      onClick={() => void loadDetail(String(d.id))}
                    >
                      <div className="nx-mkt__inv-title">{String(d.title)}</div>
                      <div className="nx-mkt__inv-meta">
                        {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                      </div>
                      {d.coverageSummary ? (
                        <div className="nx-mkt__inv-meta" style={{ marginTop: "0.35rem" }}>
                          {String(d.coverageSummary)}
                        </div>
                      ) : null}
                    </button>
                  ))}
                  {!datasets.length ? (
                    <div className="nx-mkt__empty">No datasets yet. Start with Describe.</div>
                  ) : null}
                </div>
              </aside>

              <div className="nx-mkt__work">
                <div className="nx-mkt__progress" role="tablist" aria-label="Seller pipeline">
                  {SELLER_STEPS.map((step) => {
                    const state =
                      sellerStep === step.id ? "active" : sellerStep > step.id ? "done" : "idle";
                    return (
                      <button
                        key={step.id}
                        type="button"
                        role="tab"
                        aria-selected={sellerStep === step.id}
                        className="nx-mkt__step"
                        data-state={state}
                        onClick={() => setSellerStep(step.id)}
                        title={step.blurb}
                      >
                        <span className="nx-mkt__step-num">0{step.id}</span>
                        <span className="nx-mkt__step-title">{step.title}</span>
                      </button>
                    );
                  })}
                </div>

                <section className="nx-mkt__canvas">
                  {sellerStep === 1 && (
                    <>
                      <SellerStepHeader
                        step={1}
                        title="Describe the dataset"
                        blurb="Tell buyers what this is, where it came from, and the licence you offer."
                      />
                      <div className="nx-mkt__fields">
                        <Field label="Dataset name">
                          <input
                            className="nx-mkt__input"
                            placeholder="EU B2B SaaS contacts Q1"
                            value={draft.title}
                            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                          />
                        </Field>
                        <Field label="What it represents">
                          <textarea
                            className="nx-mkt__textarea"
                            placeholder="Verified company records with domain, size, and industry…"
                            value={draft.represents}
                            onChange={(e) => setDraft({ ...draft, represents: e.target.value })}
                          />
                        </Field>
                        <div className="nx-mkt__fields nx-mkt__fields--2" style={{ marginTop: 0 }}>
                          <Field label="Origin / source">
                            <input
                              className="nx-mkt__input"
                              placeholder="First-party CRM export"
                              value={draft.origin}
                              onChange={(e) => setDraft({ ...draft, origin: e.target.value })}
                            />
                          </Field>
                          <Field label="Licence name">
                            <input
                              className="nx-mkt__input"
                              placeholder="Commercial licence"
                              value={draft.licenceName}
                              onChange={(e) => setDraft({ ...draft, licenceName: e.target.value })}
                            />
                          </Field>
                          <Field label="Proposed price (USD)">
                            <input
                              className="nx-mkt__input"
                              inputMode="decimal"
                              placeholder="100.00"
                              value={priceDollars}
                              onChange={(e) => setPriceDollars(e.target.value)}
                            />
                          </Field>
                        </div>
                        <label className="nx-mkt__check">
                          <input
                            type="checkbox"
                            checked={draft.hasShareSellRights}
                            onChange={(e) =>
                              setDraft({ ...draft, hasShareSellRights: e.target.checked })
                            }
                          />
                          I have the right to share and sell this data (formal attestation comes later)
                        </label>
                      </div>
                      <div className="nx-mkt__actions">
                        <button
                          type="button"
                          className="nx-mkt__btn nx-mkt__btn--primary"
                          disabled={busy}
                          onClick={() => void createDataset()}
                        >
                          Create draft & continue
                        </button>
                      </div>
                    </>
                  )}

                  {sellerStep === 2 && (
                    <>
                      <SellerStepHeader
                        step={2}
                        title="Import into private storage"
                        blurb="CSV, JSON, or Excel (.xlsx), max 25MB — or pull a public HTTPS JSON/CSV feed. Files stay private until published."
                      />
                      {!selectedId ? (
                        <p className="nx-mkt__lede" style={{ color: "var(--nx-mkt-warn)" }}>
                          Create a draft in Describe first.
                        </p>
                      ) : (
                        <div className="nx-mkt__fields">
                          <label
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragOver(true);
                            }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={onDrop}
                            className="nx-mkt__drop"
                            data-active={dragOver ? "true" : "false"}
                          >
                            <strong>Drop a file here, or click to browse</strong>
                            <span>Private storage · .csv · .json · .xlsx · max 25MB</span>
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
                          <div className="nx-mkt__fields nx-mkt__fields--2" style={{ marginTop: 0 }}>
                            <Field label="HTTPS API URL">
                              <input
                                className="nx-mkt__input"
                                placeholder="https://api.example.com/export.json"
                                value={apiUrl}
                                onChange={(e) => setApiUrl(e.target.value)}
                              />
                            </Field>
                            <Field label="Optional bearer token">
                              <input
                                className="nx-mkt__input"
                                placeholder="Token"
                                value={apiToken}
                                onChange={(e) => setApiToken(e.target.value)}
                              />
                            </Field>
                          </div>
                          <div className="nx-mkt__actions" style={{ marginTop: 0 }}>
                            <button
                              type="button"
                              className="nx-mkt__btn nx-mkt__btn--secondary"
                              disabled={busy || !apiUrl.trim()}
                              onClick={() => void connectApiSource()}
                            >
                              Connect API
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {sellerStep === 3 && (
                    <>
                      <SellerStepHeader
                        step={3}
                        title="Agent pipeline results"
                        blurb="Automated inspection only — owner quality acceptance and human legal review remain mandatory."
                      />
                      {!pipeline ? (
                        <p className="nx-mkt__lede">Import data to run the six-agent pipeline.</p>
                      ) : (
                        <>
                          <p className="nx-mkt__lede">
                            Version {pipeline.version}: {pipeline.originalRowCount.toLocaleString()} →{" "}
                            {pipeline.processedRowCount.toLocaleString()} rows (−
                            {pipeline.duplicatesRemoved} duplicates, +{pipeline.enrichmentAdded}{" "}
                            enrichments). Original upload preserved.
                          </p>
                          <div style={{ marginTop: "1rem" }}>
                            {pipeline.agents.map((a) => (
                              <div key={a.name} className="nx-mkt__agent">
                                <div className="nx-mkt__agent-name">{a.name}</div>
                                <div className="nx-mkt__agent-sum">{a.summary}</div>
                                <div className="nx-mkt__agent-find">
                                  {a.findings.slice(0, 2).join(" · ")}
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="nx-mkt__actions">
                            <button
                              type="button"
                              className="nx-mkt__btn nx-mkt__btn--primary"
                              onClick={() => setSellerStep(4)}
                            >
                              Continue to quality
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}

                  {sellerStep === 4 && (
                    <>
                      <SellerStepHeader
                        step={4}
                        title="Quality decision"
                        blurb="Review automated findings and accept or send back for reprocessing. This is not legal rights verification."
                      />
                      {pipeline ? (
                        <>
                          <p className="nx-mkt__lede">
                            Remaining {pipeline.processedRowCount.toLocaleString()} · removed{" "}
                            {pipeline.duplicatesRemoved} duplicates · enrichment{" "}
                            {pipeline.enrichmentAdded}. Current decision:{" "}
                            <strong style={{ color: "var(--nx-mkt-ink)" }}>
                              {pipeline.ownerDecision}
                            </strong>
                          </p>
                          {ds?.statusReason ? (
                            <p
                              className="nx-mkt__banner"
                              style={{
                                marginTop: "1rem",
                                borderColor: "rgba(245, 185, 66, 0.28)",
                                background: "rgba(245, 185, 66, 0.08)",
                                color: "#ffe8b0",
                              }}
                            >
                              {String(ds.statusReason)}
                            </p>
                          ) : null}
                          <div className="nx-mkt__actions">
                            <button
                              type="button"
                              className="nx-mkt__btn nx-mkt__btn--primary"
                              disabled={busy}
                              onClick={() => void ownerQuality("accept")}
                            >
                              Accept quality report
                            </button>
                            <button
                              type="button"
                              className="nx-mkt__btn nx-mkt__btn--secondary"
                              disabled={busy}
                              onClick={() => void ownerQuality("reprocess")}
                            >
                              Send back to processing
                            </button>
                          </div>
                        </>
                      ) : (
                        <p className="nx-mkt__lede">Run the pipeline first.</p>
                      )}
                    </>
                  )}

                  {sellerStep === 5 && (
                    <>
                      <SellerStepHeader
                        step={5}
                        title="Listing, rights & submission"
                        blurb="Price and delivery modes. Publish still requires quality acceptance and human rights approval."
                      />
                      <div className="nx-mkt__fields nx-mkt__fields--2">
                        <Field label="Price (USD)">
                          <input
                            className="nx-mkt__input"
                            value={priceDollars}
                            onChange={(e) => setPriceDollars(e.target.value)}
                          />
                        </Field>
                        <Field label="Pricing model">
                          <select
                            className="nx-mkt__select"
                            value={productForm.pricingModel}
                            onChange={(e) =>
                              setProductForm({ ...productForm, pricingModel: e.target.value })
                            }
                          >
                            <option value="one_time">One-time sale</option>
                            <option value="subscription">Subscription</option>
                          </select>
                        </Field>
                        <Field label="Licence">
                          <input
                            className="nx-mkt__input"
                            placeholder="Licence"
                            value={productForm.licenceName}
                            onChange={(e) =>
                              setProductForm({ ...productForm, licenceName: e.target.value })
                            }
                          />
                        </Field>
                        <Field label="Buyer permissions">
                          <input
                            className="nx-mkt__input"
                            placeholder="Buyer permissions"
                            value={productForm.buyerPermissions}
                            onChange={(e) =>
                              setProductForm({ ...productForm, buyerPermissions: e.target.value })
                            }
                          />
                        </Field>
                      </div>
                      <div
                        className="nx-mkt__fields"
                        style={{ marginTop: "0.85rem", gap: "0.45rem" }}
                      >
                        {(
                          [
                            ["deliveryCsv", "CSV download"],
                            ["deliveryJson", "JSON download"],
                            ["deliveryApi", "API access"],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="nx-mkt__check">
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
                      <div className="nx-mkt__actions">
                        <button
                          type="button"
                          className="nx-mkt__btn nx-mkt__btn--primary"
                          disabled={busy}
                          onClick={() => void saveProduct()}
                        >
                          Save product listing
                        </button>
                      </div>

                      <hr className="nx-mkt__divider" />

                      <h3>Rights attestation</h3>
                      <p className="nx-mkt__lede">
                        AI cannot decide legal sellability alone. Submit attestation for human review.
                      </p>
                      <div className="nx-mkt__fields nx-mkt__fields--2">
                        <Field label="Source name">
                          <input
                            className="nx-mkt__input"
                            value={rightsForm.sourceName}
                            onChange={(e) =>
                              setRightsForm({ ...rightsForm, sourceName: e.target.value })
                            }
                          />
                        </Field>
                        <Field label="Licence">
                          <input
                            className="nx-mkt__input"
                            value={rightsForm.licenceName}
                            onChange={(e) =>
                              setRightsForm({ ...rightsForm, licenceName: e.target.value })
                            }
                          />
                        </Field>
                        <Field label="Ownership authority">
                          <input
                            className="nx-mkt__input"
                            value={rightsForm.ownershipAuthority}
                            onChange={(e) =>
                              setRightsForm({ ...rightsForm, ownershipAuthority: e.target.value })
                            }
                          />
                        </Field>
                        <label className="nx-mkt__check" style={{ alignSelf: "end" }}>
                          <input
                            type="checkbox"
                            checked={rightsForm.containsPersonalData}
                            onChange={(e) =>
                              setRightsForm({
                                ...rightsForm,
                                containsPersonalData: e.target.checked,
                              })
                            }
                          />
                          Contains personal data
                        </label>
                      </div>
                      <div className="nx-mkt__actions">
                        <button
                          type="button"
                          className="nx-mkt__btn nx-mkt__btn--secondary"
                          disabled={busy}
                          onClick={() => void submitRights()}
                        >
                          Submit rights attestation
                        </button>
                      </div>
                    </>
                  )}
                </section>
              </div>
            </div>
          )}

          {tab === "buy" && (
            <div className="nx-mkt__body">
              <nav className="nx-mkt__subnav" aria-label="Buyer workspace">
                {(
                  [
                    ["overview", "Overview"],
                    ["discover", "Discover"],
                    ["library", "Purchased"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="nx-mkt__subnav-btn"
                    aria-current={buyPane === id ? "page" : undefined}
                    onClick={() => setBuyPane(id)}
                  >
                    {label}
                  </button>
                ))}
              </nav>

              {buyPane === "overview" && (
                <section className="nx-mkt__canvas">
                  <h2>Buyer overview</h2>
                  <p className="nx-mkt__lede">
                    Browse published listings, purchase under licence, then download or call the attributable Data API.
                  </p>
                  <div className="nx-mkt__metrics" style={{ marginTop: "1.15rem" }}>
                    <div className="nx-mkt__metric">
                      <b>Catalogue</b>
                      <strong>{catalog.length}</strong>
                      <span>Published datasets available to purchase</span>
                    </div>
                    <div className="nx-mkt__metric">
                      <b>Your role</b>
                      <strong style={{ fontSize: "1.05rem" }}>{String(profile?.role || "buyer")}</strong>
                      <span>Verification: {String(profile?.verificationStatus || "UNVERIFIED")}</span>
                    </div>
                    <div className="nx-mkt__metric">
                      <b>Purchases</b>
                      <strong>—</strong>
                      <span>Use Purchased after checkout to access downloads (shown when entitled)</span>
                    </div>
                  </div>
                  <div className="nx-mkt__actions">
                    <button
                      type="button"
                      className="nx-mkt__btn nx-mkt__btn--primary"
                      onClick={() => setBuyPane("discover")}
                    >
                      Browse catalogue
                    </button>
                  </div>
                </section>
              )}

              {buyPane === "discover" && (
                <section className="nx-mkt__canvas">
                  <h2>Published listings</h2>
                  <p className="nx-mkt__lede">
                    Purchase unlocks download and{" "}
                    <code style={{ color: "var(--nx-mkt-accent)", fontSize: "12px" }}>
                      /api/noro-data/marketplace/v1/datasets/[id]/records
                    </code>
                    .
                  </p>
                  <div className="nx-mkt__catalog" style={{ marginTop: "1.25rem" }}>
                    {catalog.map((l) => (
                      <article key={String(l.id)} className="nx-mkt__listing">
                        <div>
                          <h3>{String(l.title)}</h3>
                          <p>{String(l.description)}</p>
                          <div className="nx-mkt__listing-meta">{String(l.coverageSummary)}</div>
                        </div>
                        <div className="nx-mkt__listing-actions">
                          <button
                            type="button"
                            className="nx-mkt__btn nx-mkt__btn--primary"
                            disabled={busy}
                            onClick={() => void tryPurchase(String(l.id))}
                          >
                            Purchase
                          </button>
                          <button
                            type="button"
                            className="nx-mkt__btn nx-mkt__btn--secondary"
                            disabled={busy}
                            onClick={() => void tryDownload(String(l.id))}
                          >
                            Download CSV
                          </button>
                        </div>
                      </article>
                    ))}
                    {!catalog.length ? (
                      <div className="nx-mkt__empty" style={{ paddingLeft: 0 }}>
                        No published datasets yet. When sellers publish approved listings, they will appear here.
                      </div>
                    ) : null}
                  </div>
                </section>
              )}

              {buyPane === "library" && (
                <section className="nx-mkt__canvas">
                  <h2>Purchased datasets</h2>
                  <p className="nx-mkt__lede">
                    Download and API access appear here after a completed purchase on your account. NORO does not
                    invent purchase history.
                  </p>
                  <div className="nx-mkt__empty" style={{ marginTop: "1.25rem", border: "1px dashed var(--nx-mkt-line)", borderRadius: "10px" }}>
                    No purchased datasets yet. Complete checkout on a listing, then return here for download access.
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === "admin" && (
            <div className="nx-mkt__body">
              <section className="nx-mkt__canvas">
                <h2>Human review</h2>
                <p className="nx-mkt__lede">
                  Every decision needs a written reason (8+ characters). Publish only after quality and
                  legal gates both pass.
                </p>
                <div className="nx-mkt__fields" style={{ maxWidth: "32rem" }}>
                  <Field label="Decision reason">
                    <input
                      className="nx-mkt__input"
                      value={adminReason}
                      onChange={(e) => setAdminReason(e.target.value)}
                    />
                  </Field>
                </div>
                <div style={{ marginTop: "1rem" }}>
                  {queue.map((d) => (
                    <div key={String(d.id)} className="nx-mkt__admin-row">
                      <div className="nx-mkt__inv-title">{String(d.title)}</div>
                      <div className="nx-mkt__inv-meta">
                        {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                      </div>
                      <div className="nx-mkt__admin-actions">
                        {(
                          [
                            "approve",
                            "accept_quality_warn",
                            "request_evidence",
                            "reject",
                            "publish",
                            "suspend",
                            "unpublish",
                          ] as const
                        ).map((a) => (
                          <button
                            key={a}
                            type="button"
                            className="nx-mkt__btn nx-mkt__btn--secondary"
                            disabled={busy}
                            onClick={() => void adminAction(String(d.id), a)}
                          >
                            {a.replaceAll("_", " ")}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!queue.length ? (
                    <div className="nx-mkt__empty" style={{ paddingLeft: 0 }}>
                      Queue empty or admin access required.
                    </div>
                  ) : null}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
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
