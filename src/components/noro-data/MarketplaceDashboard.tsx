"use client";

import { useCallback, useEffect, useState } from "react";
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

  const [form, setForm] = useState({
    role: "seller",
    displayName: "",
    organization: "",
    country: "",
    businessContact: "",
    website: "",
    businessType: "data_provider",
  });
  const [draft, setDraft] = useState({ title: "", description: "", proposedPriceCents: "29900" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);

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

  useEffect(() => {
    void refreshProfile();
    void refreshCatalog();
  }, [refreshProfile, refreshCatalog]);

  useEffect(() => {
    if (tab === "seller") void refreshSeller();
    if (tab === "admin") void refreshAdmin();
    if (tab === "buyer") void refreshCatalog();
  }, [tab, refreshSeller, refreshAdmin, refreshCatalog]);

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
        description: draft.description,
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
    setMessage(`Import scanned. Status=${(json.dataset as { status: string }).status}`);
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
        sourceName: "Seller-declared source",
        ownershipAuthority: form.organization || "Seller organization",
        collectionMethod: "First-party collection",
        licenceName: "Custom commercial licence (pending review)",
        licenceUrl: null,
        dateCollected: "2026-10-01",
        updateFrequency: "Monthly",
        intendedResaleRights: "API and download to paying customers after N0RO approval",
        redistributionPermitted: true,
        commercialUsePermitted: true,
        attributionRequired: true,
        derivativeWorksPermitted: true,
        sublicensingPermitted: false,
        containsPersonalData: false,
        sellerAttestationAccepted: true,
        notes: "Submitted via marketplace UI",
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage(`Rights submitted. Legal=${(json.rights as { status: string }).status}`);
    void refreshSeller();
  }

  async function loadDetail(id: string) {
    setSelectedId(id);
    const { json } = await api(`/api/noro-data/marketplace/datasets/${id}`);
    if (json.ok) setDetail(json as Record<string, unknown>);
  }

  async function adminAction(id: string, action: string) {
    setBusy(true);
    setError(null);
    const { res, json } = await api(`/api/noro-data/marketplace/admin/datasets/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ action, reason: `UI ${action}` }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(String(json.message || json.code));
      return;
    }
    setMessage(`Admin ${action} → ${(json.dataset as { status: string }).status}`);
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
    setMessage(String(json.message || json.code || `HTTP ${res.status}`));
    if (res.status !== 403) setError("Unexpected purchase response");
  }

  const role = String(profile?.role || form.role);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-10 text-white">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.16em] text-[#7C5CFF]">N0RO Data Marketplace</p>
        <h1 className="text-3xl font-semibold">Seller · Buyer · Trust review</h1>
        <p className="max-w-2xl text-sm text-[#A8AABC]">
          Upload datasets, run N0RO Trust Scanner (quality + rights), and publish only after approval.
          Live payments stay disabled. Signed in as {snap?.account.email}.
        </p>
        <p className="text-sm text-[#6E7281]">
          Also see curated product{" "}
          <Link href="/company-data" className="text-[#7C5CFF] hover:text-white">
            N0RO Contractor Intelligence
          </Link>
          .
        </p>
      </header>

      <nav className="flex flex-wrap gap-2">
        {(["profile", "seller", "buyer", "admin"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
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
          <h2 className="text-xl font-semibold">Marketplace profile</h2>
          <p className="text-sm text-[#A8AABC]">
            Current role: {role}. Admin self-signup is blocked; use operator/admin grant.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Role
              <select
                className="mt-1 w-full rounded-md border border-white/10 bg-black/30 px-3 py-2"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="seller">seller</option>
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
            <h2 className="text-xl font-semibold">Create dataset</h2>
            <div className="mt-4 grid gap-3">
              <NdInput
                placeholder="Title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <textarea
                className="min-h-24 rounded-md border border-white/10 bg-black/30 px-3 py-2 text-sm"
                placeholder="Description"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
              <NdInput
                placeholder="Proposed price (cents)"
                value={draft.proposedPriceCents}
                onChange={(e) => setDraft({ ...draft, proposedPriceCents: e.target.value })}
              />
              <NdButton disabled={busy} onClick={() => void createDataset()}>
                Create draft
              </NdButton>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#12141C] p-6">
            <h2 className="text-xl font-semibold">Inventory</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {datasets.map((d) => (
                <li key={String(d.id)} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 py-2">
                  <button type="button" className="text-left hover:text-[#7C5CFF]" onClick={() => void loadDetail(String(d.id))}>
                    <span className="font-medium">{String(d.title)}</span>
                    <span className="ml-2 text-[#6E7281]">
                      {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                    </span>
                  </button>
                </li>
              ))}
              {!datasets.length && <li className="text-[#6E7281]">No datasets yet.</li>}
            </ul>
          </div>

          {selectedId && (
            <div className="rounded-xl border border-white/10 bg-[#12141C] p-6 space-y-4">
              <h2 className="text-xl font-semibold">Import & rights · {selectedId}</h2>
              <p className="text-sm text-[#A8AABC]">
                Supported: CSV, JSON (XLSX → convert to CSV). Max 25MB. Private until published.
              </p>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadCsv(f);
                }}
              />
              <NdButton disabled={busy} variant="secondary" onClick={() => void submitRights()}>
                Submit rights attestation
              </NdButton>
              {detail && (
                <pre className="max-h-80 overflow-auto rounded-lg bg-black/40 p-3 text-xs text-[#D4D7E3]">
                  {JSON.stringify(
                    {
                      dataset: detail.dataset,
                      quality: detail.quality
                        ? {
                            score: (detail.quality as { score: number }).score,
                            status: (detail.quality as { status: string }).status,
                            components: (detail.quality as { components: unknown }).components,
                          }
                        : detail.quality,
                      rights: detail.rights,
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
          <h2 className="text-xl font-semibold">Approved catalog</h2>
          <p className="mt-2 text-sm text-[#A8AABC]">
            Redacted previews only. Purchase attempts return purchase_disabled until live payments are approved.
          </p>
          <ul className="mt-4 space-y-4">
            {catalog.map((l) => (
              <li key={String(l.id)} className="border-b border-white/5 pb-4">
                <h3 className="text-lg font-medium">{String(l.title)}</h3>
                <p className="text-sm text-[#A8AABC]">{String(l.description)}</p>
                <p className="mt-2 text-xs text-[#6E7281]">
                  {String(l.coverageSummary)} · attribution: {String(l.attributionNotice || "n/a")} ·
                  independently verified fields: false
                </p>
                <NdButton className="mt-3" disabled={busy} onClick={() => void tryPurchase(String(l.id))}>
                  Buy (disabled)
                </NdButton>
              </li>
            ))}
            {!catalog.length && <li className="text-[#6E7281]">No published datasets yet.</li>}
          </ul>
        </section>
      )}

      {tab === "admin" && (
        <section className="rounded-xl border border-white/10 bg-[#12141C] p-6">
          <h2 className="text-xl font-semibold">Review queue</h2>
          <p className="mt-2 text-sm text-[#A8AABC]">
            Requires marketplace admin role or internal operator key. Quality pass alone never publishes.
          </p>
          <ul className="mt-4 space-y-3 text-sm">
            {queue.map((d) => (
              <li key={String(d.id)} className="rounded-md border border-white/10 p-3">
                <div className="font-medium">{String(d.title)}</div>
                <div className="text-[#6E7281]">
                  {String(d.status)} · Q:{String(d.qualityStatus)} · L:{String(d.legalStatus)}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["approve", "request_evidence", "reject", "publish", "suspend"] as const).map((a) => (
                    <NdButton key={a} variant="secondary" disabled={busy} onClick={() => void adminAction(String(d.id), a)}>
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
    <AuthGate>
      <MarketplaceInner />
    </AuthGate>
  );
}
