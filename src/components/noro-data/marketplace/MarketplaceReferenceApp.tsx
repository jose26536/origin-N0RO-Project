"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { NoroLogoMark, NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import { useNoroSession } from "../session";
import {
  categoryLabel,
  centsFromDollars,
  dollarsFromCents,
  initialsFromEmail,
} from "./format";

type View = "browse" | "seller" | "upload" | "detail" | "admin" | "auth";
type AuthStep = 1 | 2 | 3;
type UploadStep = 1 | 2 | 3;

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
  return String(json.message || json.code || fallback);
}

const CATEGORIES = ["All", "Business", "Finance", "Marketing", "Healthcare", "Technology"] as const;

export function MarketplaceReferenceApp() {
  const { snap, post, loading: sessionLoading, sessionUnavailable, refresh } = useNoroSession();
  const [view, setView] = useState<View>("browse");
  const [authStep, setAuthStep] = useState<AuthStep>(1);
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [authRole, setAuthRole] = useState<"buyer" | "seller">("buyer");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [terms, setTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [catalog, setCatalog] = useState<Array<Record<string, unknown>>>([]);
  const [datasets, setDatasets] = useState<Array<Record<string, unknown>>>([]);
  const [salesReport, setSalesReport] = useState<Record<string, unknown> | null>(null);
  const [queue, setQueue] = useState<Array<Record<string, unknown>>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [purchaseEnabled, setPurchaseEnabled] = useState(false);

  const [searchQ, setSearchQ] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [uploadStep, setUploadStep] = useState<UploadStep>(1);
  const [dragOver, setDragOver] = useState(false);
  const [priceDollars, setPriceDollars] = useState("100.00");
  const [draft, setDraft] = useState({
    title: "",
    represents: "",
    origin: "",
    licenceName: "Commercial licence",
    category: "Business",
    hasShareSellRights: false,
  });
  const [profileForm, setProfileForm] = useState({
    role: "buyer" as "buyer" | "seller",
    displayName: "",
    organization: "",
    country: "",
    businessContact: "",
    website: "",
    businessType: "data_provider",
  });

  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshProfile = useCallback(async () => {
    const { json } = await api("/api/noro-data/marketplace/profile");
    if (json.ok) {
      const p = (json.profile as Record<string, unknown>) ?? null;
      setProfile(p);
      if (p) {
        setProfileForm({
          role: String(p.role) === "seller" ? "seller" : "buyer",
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

  const refreshCatalog = useCallback(async (q?: string, cat?: string) => {
    const params = new URLSearchParams();
    if (q?.trim()) params.set("q", q.trim());
    if (cat && cat !== "All") params.set("category", cat.toLowerCase());
    const { json } = await api(`/api/noro-data/marketplace/catalog?${params.toString()}`);
    if (json.ok) {
      setCatalog((json.listings as Array<Record<string, unknown>>) || []);
      setPurchaseEnabled(Boolean(json.purchaseEnabled));
    }
  }, []);

  const refreshSeller = useCallback(async () => {
    const { res, json } = await api("/api/noro-data/marketplace/seller/datasets");
    if (res.ok && json.ok) setDatasets((json.datasets as Array<Record<string, unknown>>) || []);
    const sales = await api("/api/noro-data/marketplace/seller/sales");
    if (sales.res.ok && sales.json.ok) setSalesReport(sales.json as Record<string, unknown>);
  }, []);

  const refreshAdmin = useCallback(async () => {
    const { res, json } = await api("/api/noro-data/marketplace/admin/queue");
    if (res.ok && json.ok) setQueue((json.queue as Array<Record<string, unknown>>) || []);
  }, []);

  useEffect(() => {
    if (sessionLoading) return;
    if (!snap) {
      setView("auth");
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      await Promise.all([refreshProfile(), refreshCatalog()]);
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionLoading, snap, refreshProfile, refreshCatalog]);

  useEffect(() => {
    if (!snap || !profile) return;
    if (profileForm.role === "seller") void refreshSeller();
  }, [snap, profile, profileForm.role, refreshSeller]);

  const ledger = salesReport?.ledger as Record<string, unknown> | undefined;
  const salesRows = (salesReport?.sales as Array<Record<string, unknown>>) || [];
  const settledSales = salesRows.filter((r) => r.settlementStatus === "settled");

  const sellerStats = useMemo(
    () => ({
      datasets: datasets.length,
      salesCount: settledSales.length,
      gross: Number(ledger?.grossCents ?? 0),
      net: Number(ledger?.netCents ?? 0),
    }),
    [datasets.length, settledSales.length, ledger],
  );

  async function completeAuthSignup() {
    setError(null);
    if (!fullName.trim()) return setError("Full name is required.");
    if (!email.trim()) return setError("Business email is required.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== password2) return setError("Passwords do not match.");
    if (!terms) return setError("Accept the Terms and Privacy policy to continue.");
    setBusy(true);
    const json = await post({
      action: "signup",
      email,
      password,
      returnTo: "/data/marketplace",
    });
    setBusy(false);
    if (!json.ok) {
      setError(String(json.error ?? "Could not create account"));
      return;
    }
    setAuthStep(3);
    setMessage("Account created. Complete your marketplace profile next.");
    await refresh();
    setProfileForm((f) => ({
      ...f,
      role: authRole,
      displayName: fullName,
      businessContact: email,
    }));
  }

  async function completeAuthSignin() {
    setError(null);
    setBusy(true);
    const json = await post({ action: "signin", email, password, returnTo: "/data/marketplace" });
    setBusy(false);
    if (!json.ok) {
      setError(String(json.error ?? "Could not sign in"));
      return;
    }
    await refresh();
    setView("browse");
  }

  async function saveProfile() {
    setBusy(true);
    setError(null);
    const { res, json } = await api("/api/noro-data/marketplace/profile", {
      method: "PUT",
      body: JSON.stringify(profileForm),
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    setProfile(json.profile as Record<string, unknown>);
    setMessage("Profile saved.");
    setView(profileForm.role === "seller" ? "seller" : "browse");
    if (profileForm.role === "seller") await refreshSeller();
    else await refreshCatalog();
  }

  async function createDraftAndContinue() {
    if (!draft.title.trim() || !draft.represents.trim() || !draft.origin.trim()) {
      setError("Dataset name, description, and origin are required.");
      return;
    }
    if (!draft.hasShareSellRights) {
      setError("Confirm redistribution rights declaration before continuing.");
      return;
    }
    setBusy(true);
    const { res, json } = await api("/api/noro-data/marketplace/seller/datasets", {
      method: "POST",
      body: JSON.stringify({
        title: draft.title,
        description: draft.represents,
        represents: draft.represents,
        origin: draft.origin,
        licenceName: draft.licenceName,
        hasShareSellRights: draft.hasShareSellRights,
        proposedPriceCents: Number(centsFromDollars(priceDollars)) || null,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    const id = (json.dataset as { id: string }).id;
    setSelectedId(id);
    setUploadStep(2);
    setMessage("Draft saved. Upload your file next.");
    await refreshSeller();
  }

  async function uploadFile(file: File) {
    if (!selectedId) {
      setError("Save dataset details before uploading.");
      return;
    }
    setBusy(true);
    const fd = new FormData();
    fd.set("file", file);
    const { res, json } = await api(`/api/noro-data/marketplace/datasets/${selectedId}/import`, {
      method: "POST",
      body: fd,
    });
    setBusy(false);
    if (!res.ok) {
      setError(friendlyError(json as Record<string, unknown>));
      return;
    }
    setDetail(json as Record<string, unknown>);
    setUploadStep(3);
    setMessage("File imported. Processing results are shown on review.");
    await refreshSeller();
  }

  async function loadDetail(id: string) {
    setSelectedId(id);
    const { json } = await api(`/api/noro-data/marketplace/datasets/${id}`);
    if (json.ok) setDetail(json as Record<string, unknown>);
    setView("detail");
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
          ? (json.purchase as { checkoutUrl: string }).checkoutUrl
          : null;
    if (checkoutUrl) {
      window.location.assign(checkoutUrl);
      return;
    }
    setMessage(typeof json.message === "string" ? json.message : "Purchase recorded under current purchase mode.");
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void uploadFile(f);
  }

  if (sessionLoading || loading) {
    return (
      <div className="mp-ref flex min-h-dvh items-center justify-center">
        <p className="text-sm text-slate-500">Loading marketplace…</p>
      </div>
    );
  }

  if (sessionUnavailable) {
    return (
      <div className="mp-ref flex min-h-dvh items-center justify-center px-6">
        <p className="text-sm text-slate-600">Session unavailable. Retry shortly.</p>
      </div>
    );
  }

  if (!snap || view === "auth") {
    return (
      <div className="mp-ref mp-ref__auth-split">
        <div className="mp-ref__auth-brand">
          <NoroWordmark size={34} className="[&>span:last-child]:text-white" />
          <h1 style={{ marginTop: "1.5rem", fontSize: "2rem", fontWeight: 700, color: "#f8fafc" }}>
            Join NORO Marketplace
          </h1>
          <p style={{ marginTop: "0.75rem", maxWidth: "28rem", lineHeight: 1.55, color: "#cbd5e1" }}>
            Professional data products with private import, automated inspection, and human approval before publish.
          </p>
        </div>
        <div className="mp-ref__auth-form">
          {authStep === 1 && (
            <>
              <h2 style={{ margin: 0, fontSize: "1.5rem" }}>Choose account type</h2>
              <p style={{ color: "#64748b", fontSize: 14 }}>Step 1 of 3</p>
              <div className="mp-ref__metrics" style={{ marginTop: "1rem" }}>
                <button
                  type="button"
                  className="mp-ref__metric"
                  style={{ cursor: "pointer", textAlign: "left" }}
                  aria-pressed={authRole === "buyer"}
                  onClick={() => setAuthRole("buyer")}
                >
                  <label>Buyer</label>
                  <strong>Browse & purchase</strong>
                  <span style={{ fontSize: 12, color: "#64748b" }}>Access published datasets under licence</span>
                </button>
                <button
                  type="button"
                  className="mp-ref__metric"
                  style={{ cursor: "pointer", textAlign: "left" }}
                  aria-pressed={authRole === "seller"}
                  onClick={() => setAuthRole("seller")}
                >
                  <label>Seller</label>
                  <strong>Upload & publish</strong>
                  <span style={{ fontSize: 12, color: "#64748b" }}>Private pipeline with admin review</span>
                </button>
              </div>
              <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => setAuthStep(2)}>
                Continue
              </button>
            </>
          )}
          {authStep === 2 && (
            <>
              <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
                <button
                  type="button"
                  className="mp-ref__btn mp-ref__btn--secondary"
                  aria-pressed={authMode === "signup"}
                  onClick={() => setAuthMode("signup")}
                >
                  Sign up
                </button>
                <button
                  type="button"
                  className="mp-ref__btn mp-ref__btn--secondary"
                  aria-pressed={authMode === "signin"}
                  onClick={() => setAuthMode("signin")}
                >
                  Sign in
                </button>
              </div>
              <h2 style={{ margin: 0 }}>{authMode === "signup" ? "Create account" : "Sign in"}</h2>
              <p style={{ color: "#64748b", fontSize: 14 }}>Step 2 of 3 · {authRole === "seller" ? "Seller" : "Buyer"}</p>
              {error ? <div className="mp-ref__alert mp-ref__alert--err">{error}</div> : null}
              <a
                href={`/auth/google?next=${encodeURIComponent("/data/marketplace")}`}
                className="mp-ref__btn mp-ref__btn--secondary"
                style={{ width: "100%", marginTop: "1rem", textDecoration: "none" }}
              >
                Continue with Google
              </a>
              <div className="mp-ref__field" style={{ marginTop: "1rem" }}>
                <span>Full name</span>
                <input className="mp-ref__input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="mp-ref__field">
                <span>Business email</span>
                <input className="mp-ref__input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="mp-ref__field">
                <span>Password</span>
                <input
                  className="mp-ref__input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {authMode === "signup" ? (
                <>
                  <div className="mp-ref__field">
                    <span>Confirm password</span>
                    <input
                      className="mp-ref__input"
                      type={showPassword ? "text" : "password"}
                      value={password2}
                      onChange={(e) => setPassword2(e.target.value)}
                    />
                  </div>
                  <label style={{ display: "flex", gap: "0.5rem", fontSize: 13, marginBottom: "1rem" }}>
                    <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                    I agree to the Terms and Privacy policy
                  </label>
                </>
              ) : null}
              <button
                type="button"
                className="mp-ref__btn mp-ref__btn--secondary"
                style={{ marginBottom: "0.75rem" }}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Hide" : "Show"} password
              </button>
              <button
                type="button"
                className="mp-ref__btn mp-ref__btn--primary"
                disabled={busy}
                onClick={() => void (authMode === "signup" ? completeAuthSignup() : completeAuthSignin())}
              >
                {busy ? "Working…" : authMode === "signup" ? "Create account" : "Sign in"}
              </button>
            </>
          )}
          {authStep === 3 && snap && (
            <>
              <h2 style={{ margin: 0 }}>Complete marketplace profile</h2>
              <p style={{ color: "#64748b" }}>Step 3 of 3</p>
              {message ? <div className="mp-ref__alert mp-ref__alert--ok">{message}</div> : null}
              {error ? <div className="mp-ref__alert mp-ref__alert--err">{error}</div> : null}
              {!profile ? (
                <>
                  <div className="mp-ref__field">
                    <span>Display name</span>
                    <input
                      className="mp-ref__input"
                      value={profileForm.displayName}
                      onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                    />
                  </div>
                  <div className="mp-ref__field">
                    <span>Organization</span>
                    <input
                      className="mp-ref__input"
                      value={profileForm.organization}
                      onChange={(e) => setProfileForm({ ...profileForm, organization: e.target.value })}
                    />
                  </div>
                  <button type="button" className="mp-ref__btn mp-ref__btn--primary" disabled={busy} onClick={() => void saveProfile()}>
                    Finish onboarding
                  </button>
                </>
              ) : (
                <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => setView(profileForm.role === "seller" ? "seller" : "browse")}>
                  Enter marketplace
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  const emailLabel = snap.account.email;
  const needsProfile = !profile;

  return (
    <div className="mp-ref">
      <div className="mp-ref__layout">
        <aside className="mp-ref__sidebar">
          <Link href="/" className="mp-ref__brand">
            <NoroLogoMark size={28} />
            <span className="mp-ref__brand-title">NORO</span>
          </Link>
          <div>
            <p className="mp-ref__nav-group-label">Marketplace</p>
            <nav className="mp-ref__nav">
              <button type="button" className="mp-ref__nav-btn" aria-current={view === "browse" ? "page" : undefined} onClick={() => setView("browse")}>
                Browse
              </button>
              <button type="button" className="mp-ref__nav-btn" aria-current={view === "seller" ? "page" : undefined} onClick={() => { setView("seller"); void refreshSeller(); }}>
                Seller dashboard
              </button>
              <button type="button" className="mp-ref__nav-btn" aria-current={view === "upload" ? "page" : undefined} onClick={() => setView("upload")}>
                Upload dataset
              </button>
              {String(profile?.role) === "admin" ? (
                <button type="button" className="mp-ref__nav-btn" aria-current={view === "admin" ? "page" : undefined} onClick={() => { setView("admin"); void refreshAdmin(); }}>
                  Admin review
                </button>
              ) : null}
            </nav>
          </div>
        </aside>

        <div className="mp-ref__main">
          <header className="mp-ref__topbar">
            <form
              className="mp-ref__search"
              onSubmit={(e) => {
                e.preventDefault();
                void refreshCatalog(searchQ, category);
                setView("browse");
              }}
            >
              <input
                placeholder="Search datasets…"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
            </form>
            <div className="mp-ref__top-actions">
              <span style={{ fontSize: 13, color: "#64748b" }}>{emailLabel}</span>
              <span className="mp-ref__avatar">{initialsFromEmail(emailLabel)}</span>
            </div>
          </header>

          <main className="mp-ref__content">
            {message ? <div className="mp-ref__alert mp-ref__alert--ok">{message}</div> : null}
            {error ? <div className="mp-ref__alert mp-ref__alert--err" role="alert">{error}</div> : null}

            {needsProfile ? (
              <div className="mp-ref__panel">
                <h2>Complete your marketplace profile</h2>
                <p style={{ color: "#64748b" }}>Required before browsing or selling.</p>
                <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => setView("auth")}>
                  Continue onboarding
                </button>
              </div>
            ) : null}

            {!needsProfile && view === "browse" && (
              <>
                <div className="mp-ref__page-head">
                  <div>
                    <h1>Marketplace</h1>
                    <p>Discover published datasets from approved sellers. All listings come from the live catalogue API.</p>
                  </div>
                  <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => { setProfileForm({ ...profileForm, role: "seller" }); setView("upload"); }}>
                    Become a seller
                  </button>
                </div>
                <div className="mp-ref__trust">
                  {[
                    ["Human review", "Publish requires admin approval"],
                    ["Secure checkout", purchaseEnabled ? "Stripe test / ledger mode" : "Purchases disabled in config"],
                    ["Private uploads", "Seller files stay private until publish"],
                    ["Attributable API", "Download + records API after entitlement"],
                  ].map(([t, s]) => (
                    <div key={t} className="mp-ref__trust-item">
                      {t}
                      <span>{s}</span>
                    </div>
                  ))}
                </div>
                <div className="mp-ref__filters">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="mp-ref__chip"
                      aria-pressed={category === c}
                      onClick={() => {
                        setCategory(c);
                        void refreshCatalog(searchQ, c);
                      }}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                {catalog.length ? (
                  <div className="mp-ref__grid">
                    {catalog.map((l) => (
                      <article key={String(l.id)} className="mp-ref__card">
                        <div className="mp-ref__card-media" />
                        <div className="mp-ref__card-body">
                          <span className="mp-ref__card-tag">{categoryLabel(l.category)}</span>
                          <h3>{String(l.title)}</h3>
                          <p>{String(l.description || l.coverageSummary || "Published dataset")}</p>
                          <div className="mp-ref__card-foot">
                            <span className="mp-ref__price">
                              {dollarsFromCents((l.checkoutPriceCents ?? l.proposedPriceCents) as number)}
                            </span>
                            <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => void loadDetail(String(l.id))}>
                              View
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="mp-ref__empty">
                    <h2>No published datasets yet</h2>
                    <p>The catalogue is empty. Sellers can upload datasets through the guided pipeline; listings appear here only after quality and rights approval.</p>
                    <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => setView("upload")}>
                      Start as a seller
                    </button>
                  </div>
                )}
              </>
            )}

            {!needsProfile && view === "seller" && (
              <>
                <div className="mp-ref__page-head">
                  <div>
                    <h1>Seller dashboard</h1>
                    <p>Metrics from your authenticated seller datasets and sales report API.</p>
                  </div>
                  <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => setView("upload")}>
                    Upload dataset
                  </button>
                </div>
                <div className="mp-ref__metrics">
                  <div className="mp-ref__metric">
                    <label>Total datasets</label>
                    <strong>{sellerStats.datasets}</strong>
                  </div>
                  <div className="mp-ref__metric">
                    <label>Settled sales</label>
                    <strong>{sellerStats.salesCount}</strong>
                  </div>
                  <div className="mp-ref__metric">
                    <label>Net earnings (ledger)</label>
                    <strong>{dollarsFromCents(sellerStats.net)}</strong>
                  </div>
                </div>
                <div className="mp-ref__panel">
                  <h3 style={{ marginTop: 0 }}>My datasets</h3>
                  {datasets.length ? (
                    <table className="mp-ref__table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Status</th>
                          <th>Quality</th>
                          <th>Legal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {datasets.map((d) => (
                          <tr key={String(d.id)}>
                            <td>{String(d.title)}</td>
                            <td>
                              <span className={`mp-ref__badge ${String(d.status) === "PUBLISHED" ? "mp-ref__badge--ok" : "mp-ref__badge--muted"}`}>
                                {String(d.status)}
                              </span>
                            </td>
                            <td>{String(d.qualityStatus)}</td>
                            <td>{String(d.legalStatus)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p style={{ color: "#64748b" }}>No datasets yet. Upload your first dataset to begin the review pipeline.</p>
                  )}
                </div>
                {salesReport?.payoutNote ? (
                  <p style={{ fontSize: 12, color: "#64748b", marginTop: "0.75rem" }}>{String(salesReport.payoutNote)}</p>
                ) : null}
              </>
            )}

            {!needsProfile && view === "upload" && (
              <>
                <div className="mp-ref__page-head">
                  <div>
                    <h1>Upload dataset</h1>
                    <p>Three-step guided experience connected to the existing import and metadata APIs.</p>
                  </div>
                </div>
                <div className="mp-ref__wizard-steps">
                  {(["Dataset details", "Upload file", "Review & submit"] as const).map((label, i) => (
                    <div key={label} className="mp-ref__wizard-step" data-active={uploadStep === i + 1 ? "true" : undefined}>
                      {i + 1}. {label}
                    </div>
                  ))}
                </div>
                <div className="mp-ref__panel">
                  {uploadStep === 1 && (
                    <>
                      <div className="mp-ref__field">
                        <span>Dataset title</span>
                        <input className="mp-ref__input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                      </div>
                      <div className="mp-ref__field">
                        <span>Category</span>
                        <select className="mp-ref__select" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                          {CATEGORIES.filter((c) => c !== "All").map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      <div className="mp-ref__field">
                        <span>Description</span>
                        <textarea className="mp-ref__textarea" value={draft.represents} onChange={(e) => setDraft({ ...draft, represents: e.target.value })} />
                      </div>
                      <div className="mp-ref__field">
                        <span>Origin / source</span>
                        <input className="mp-ref__input" value={draft.origin} onChange={(e) => setDraft({ ...draft, origin: e.target.value })} />
                      </div>
                      <div className="mp-ref__field">
                        <span>Price (USD)</span>
                        <input className="mp-ref__input" value={priceDollars} onChange={(e) => setPriceDollars(e.target.value)} />
                      </div>
                      <label style={{ display: "flex", gap: "0.5rem", fontSize: 13 }}>
                        <input type="checkbox" checked={draft.hasShareSellRights} onChange={(e) => setDraft({ ...draft, hasShareSellRights: e.target.checked })} />
                        I declare redistribution rights for human review (not automatic legal verification)
                      </label>
                      <button type="button" className="mp-ref__btn mp-ref__btn--primary" disabled={busy} style={{ marginTop: "1rem" }} onClick={() => void createDraftAndContinue()}>
                        Continue to upload
                      </button>
                    </>
                  )}
                  {uploadStep === 2 && (
                    <>
                      <label
                        className="mp-ref__drop"
                        data-active={dragOver ? "true" : undefined}
                        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={onDrop}
                      >
                        <strong>Drag & drop or browse</strong>
                        <span>CSV, JSON, XLSX · max 25MB · private storage</span>
                        <input
                          type="file"
                          className="sr-only"
                          accept=".csv,.json,.xlsx,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void uploadFile(f);
                          }}
                        />
                      </label>
                      <button type="button" className="mp-ref__btn mp-ref__btn--secondary" style={{ marginTop: "1rem" }} onClick={() => setUploadStep(1)}>
                        Back
                      </button>
                    </>
                  )}
                  {uploadStep === 3 && (
                    <>
                      <p style={{ color: "#64748b" }}>
                        Dataset <strong>{selectedId}</strong> is in the pipeline. Publication requires owner quality acceptance, rights attestation, and administrative approval.
                      </p>
                      {detail?.pipeline ? (
                        <pre style={{ fontSize: 12, background: "#f8fafc", padding: "1rem", borderRadius: 8, overflow: "auto" }}>
                          {JSON.stringify(detail.pipeline, null, 2)}
                        </pre>
                      ) : (
                        <p>Import a file on step 1 to see processing output here.</p>
                      )}
                      <button type="button" className="mp-ref__btn mp-ref__btn--primary" onClick={() => setView("seller")}>
                        Back to seller dashboard
                      </button>
                    </>
                  )}
                </div>
              </>
            )}

            {!needsProfile && view === "detail" && selectedId && (
              <div className="mp-ref__panel">
                <button type="button" className="mp-ref__btn mp-ref__btn--secondary" onClick={() => setView("browse")}>← Back</button>
                <h1 style={{ marginTop: "1rem" }}>{String((detail?.dataset as { title?: string })?.title || "Dataset")}</h1>
                <p style={{ color: "#64748b" }}>{String((detail?.dataset as { description?: string })?.description || "")}</p>
                <p><strong>Price:</strong> {dollarsFromCents((detail?.product as { priceCents?: number })?.priceCents)}</p>
                <p style={{ fontSize: 13, color: "#64748b" }}>
                  Purchase uses the configured marketplace mode (Stripe test checkout or ledger). Live charges remain disabled unless explicitly configured.
                </p>
                <button type="button" className="mp-ref__btn mp-ref__btn--primary" disabled={busy} onClick={() => void tryPurchase(selectedId)}>
                  Purchase dataset
                </button>
              </div>
            )}

            {!needsProfile && view === "admin" && (
              <div className="mp-ref__panel">
                <h1>Admin review queue</h1>
                {queue.length ? (
                  <ul>
                    {queue.map((d) => (
                      <li key={String(d.id)} style={{ marginBottom: "0.5rem" }}>
                        {String(d.title)} — {String(d.status)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ color: "#64748b" }}>Queue empty or admin access required.</p>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
