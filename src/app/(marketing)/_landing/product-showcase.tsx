"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ArrowRight, Check, Search, SlidersHorizontal } from "lucide-react";
import { PRODUCT_NAV, type ProductNavKey } from "@/lib/noro-data/product-nav";
import { ProductIcon, StatusBadge } from "@/components/n0ro/brand";
import exampleProfileJson from "@/lib/noro-data/verify/example-profile.json";
import type { VerifiedProfile } from "@/lib/noro-data/verify/types";

const example = exampleProfileJson as VerifiedProfile;

const COPY: Record<ProductNavKey, { headline: string; points: string[]; cta: string }> = {
  leads: {
    headline: "Prospect from evidence, not from guesswork.",
    points: [
      "Save an ICP with country, industry, people role and evidence requirements",
      "Every match explains why it qualified, with sources and last-checked date",
      "Lists and a pipeline board keep qualified accounts moving",
      "Public Shopify storefront discovery for commerce-focused teams",
    ],
    cta: "Open Leads",
  },
  commerce: {
    headline: "See what stores sell, and how it changes.",
    points: [
      "Register public Shopify stores and observe catalogs on a schedule",
      "Product database with price, currency, category and variant filters",
      "Price and product history built only from stored observations",
      "Signals for catalog, pricing and technology activity, with source lineage",
    ],
    cta: "Open E-commerce",
  },
  verify: {
    headline: "Verification status is the headline, not a footnote.",
    points: [
      "Resolve a legal entity against GLEIF; match SEC EDGAR issuers where they exist",
      "Status, source, link and retrieval time on every field",
      "Missing parents are marked “not proven”, never filled in",
      "When names collide you choose the entity; nothing is merged for you",
    ],
    cta: "Verify a company",
  },
  intelligence: {
    headline: "Ask the graph. Keep every claim traceable.",
    points: [
      "Stored evidence is answered first and is never AI-written",
      "Optional AI analysis must cite evidence IDs, or it is discarded",
      "Signals, changes, trends and watchlists per company",
      "Uncertainty is shown next to the answer, not hidden",
    ],
    cta: "Open Intelligence",
  },
};

export function ProductShowcase() {
  const [active, setActive] = useState<ProductNavKey>("leads");
  const product = PRODUCT_NAV.find((p) => p.key === active)!;
  const copy = COPY[active];

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Products">
        {PRODUCT_NAV.map((p) => (
          <button
            key={p.key}
            role="tab"
            aria-selected={active === p.key}
            onClick={() => setActive(p.key)}
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
              active === p.key ? "border-[var(--line-3)] bg-white/[0.05]" : "border-[var(--line-1)] hover:border-[var(--line-2)]"
            }`}
            style={active === p.key ? ({ boxShadow: `0 0 0 1px ${p.accent}33, 0 12px 40px -20px ${p.accent}` } as CSSProperties) : undefined}
          >
            <ProductIcon product={p.key} />
            <span>
              <span className="block text-[14px] font-semibold">{p.label}</span>
              <span className="block text-[11.5px] text-[var(--fg-3)]">{p.subtitle}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)]">
        <div key={active} className="n-rise lg:pt-6">
          <p className="n-eyebrow" style={{ color: product.accent }}>{product.label} · {product.subtitle}</p>
          <h3 className="n-h2 mt-3">{copy.headline}</h3>
          <ul className="mt-6 space-y-3">
            {copy.points.map((pt) => (
              <li key={pt} className="flex gap-3 text-[14px] leading-relaxed text-[var(--fg-2)]">
                <Check className="mt-1 h-4 w-4 flex-none" style={{ color: product.accent }} />
                {pt}
              </li>
            ))}
          </ul>
          <Link href={product.href} className="n-btn n-btn--secondary mt-8">
            {copy.cta} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div key={`${active}-ui`} className="n-rise">
          {active === "leads" ? <LeadsPreview /> : null}
          {active === "commerce" ? <CommercePreview /> : null}
          {active === "verify" ? <VerifyPreview /> : null}
          {active === "intelligence" ? <IntelPreview /> : null}
        </div>
      </div>
    </div>
  );
}

function Window({ title, accent, children, caption }: { title: string; accent: string; children: React.ReactNode; caption: string }) {
  return (
    <figure>
      <div className="n-frame overflow-hidden">
        <div className="flex items-center gap-3 border-b border-[var(--line-1)] px-4 py-3">
          <span className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          </span>
          <span className="n-mono text-[11px] text-[var(--fg-3)]">{title}</span>
          <span className="ml-auto h-1.5 w-1.5 rounded-full" style={{ background: accent, boxShadow: `0 0 10px ${accent}` }} />
        </div>
        <div className="p-4 sm:p-5">{children}</div>
      </div>
      <figcaption className="n-mono mt-3 text-[11px] text-[var(--fg-4)]">{caption}</figcaption>
    </figure>
  );
}

function Bar({ w, className = "" }: { w: string; className?: string }) {
  return <span className={`block h-2 rounded-full bg-white/[0.08] ${className}`} style={{ width: w }} />;
}

function LeadsPreview() {
  const filters = ["Country", "Industry", "People role"];
  const cols = ["Company", "Country", "Why it matched", "Confidence", "Sources"];
  return (
    <Window title="n0ro.com/data/leads" accent="#00D9FF" caption="Interface preview · rows populate from your own ICP searches">
      <div className="grid gap-4 sm:grid-cols-[170px_1fr]">
        <aside className="hidden rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-3 sm:block">
          <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--fg-2)]">
            <SlidersHorizontal className="h-3.5 w-3.5" /> ICP filters
          </p>
          <div className="mt-3 space-y-3">
            {filters.map((f) => (
              <div key={f}>
                <p className="text-[10.5px] text-[var(--fg-3)]">{f}</p>
                <span className="mt-1 block h-7 rounded-md border border-[var(--line-2)] bg-[var(--ink-2)]" />
              </div>
            ))}
            <p className="flex items-center gap-2 text-[11px] text-[var(--fg-2)]"><span className="h-3 w-3 rounded-[3px] bg-[#00D9FF]/80" /> Domain recorded</p>
            <p className="flex items-center gap-2 text-[11px] text-[var(--fg-2)]"><span className="h-3 w-3 rounded-[3px] border border-[var(--line-3)]" /> Multiple sources</p>
          </div>
        </aside>
        <div className="min-w-0">
          <div className="flex h-9 items-center gap-2 rounded-lg border border-[var(--line-2)] bg-[var(--ink-1)] px-3 text-[12px] text-[var(--fg-3)]">
            <Search className="h-3.5 w-3.5" /> Find 10 software companies in the United States.
          </div>
          <div className="mt-3 overflow-hidden rounded-lg border border-[var(--line-1)]">
            <div className="grid grid-cols-[1.3fr_0.6fr_1.4fr_0.8fr_0.7fr] gap-3 bg-[var(--ink-3)] px-3 py-2">
              {cols.map((c) => (
                <span key={c} className="n-mono truncate text-[9.5px] uppercase tracking-[0.08em] text-[var(--fg-3)]">{c}</span>
              ))}
            </div>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="grid grid-cols-[1.3fr_0.6fr_1.4fr_0.8fr_0.7fr] items-center gap-3 border-t border-[var(--line-1)] px-3 py-3">
                <span className="flex items-center gap-2"><span className="h-5 w-5 rounded-md bg-white/[0.07]" /><Bar w={`${70 - i * 6}%`} /></span>
                <Bar w="60%" />
                <span className="space-y-1.5"><Bar w={`${88 - i * 5}%`} /><Bar w="55%" /></span>
                <span className="block h-1 rounded-full bg-white/[0.06]"><span className="block h-1 rounded-full bg-gradient-to-r from-[#7C5CFF] to-[#00D9FF] opacity-50" style={{ width: `${80 - i * 9}%` }} /></span>
                <Bar w="70%" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Window>
  );
}

function CommercePreview() {
  return (
    <Window title="n0ro.com/commerce/products" accent="#C77DFF" caption="Interface preview · prices and history come only from stored public-catalog observations">
      <div className="grid gap-3 sm:grid-cols-3">
        {["Observed stores", "Products in catalog", "Active signals"].map((k) => (
          <div key={k} className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-3">
            <p className="n-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--fg-3)]">{k}</p>
            <Bar w="40%" className="mt-3 h-4" />
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-4">
        <div className="flex items-center justify-between">
          <p className="text-[12px] font-semibold text-[var(--fg-2)]">Price history</p>
          <span className="n-mono text-[10px] text-[var(--fg-4)]">schematic</span>
        </div>
        <svg viewBox="0 0 400 110" className="mt-2 h-28 w-full" preserveAspectRatio="none">
          {[20, 50, 80].map((y) => (
            <line key={y} x1="0" x2="400" y1={y} y2={y} stroke="rgba(255,255,255,0.05)" />
          ))}
          <path d="M0 70 H70 V55 H150 V55 H190 V82 H260 V82 H300 V48 H400" fill="none" stroke="#C77DFF" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="5 5" />
          {[[70, 55], [190, 82], [300, 48]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="3.5" fill="#07080f" stroke="#C77DFF" strokeOpacity="0.8" strokeWidth="1.5" />
          ))}
        </svg>
        <p className="n-mono text-[10px] text-[var(--fg-4)]">Each step is a stored observation with source evidence</p>
      </div>
      <div className="mt-3 space-y-2">
        {["Pricing activity", "Catalog expansion", "Technology change"].map((s, i) => (
          <div key={s} className="flex items-center gap-3 rounded-lg border border-[var(--line-1)] bg-[var(--ink-1)] px-3 py-2.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C77DFF]" />
            <span className="text-[12px] text-[var(--fg-2)]">{s}</span>
            <Bar w={`${30 - i * 4}%`} className="ml-auto" />
          </div>
        ))}
      </div>
    </Window>
  );
}

function VerifyPreview() {
  const f = example.fields;
  const rows: Array<[string, (typeof f)[keyof typeof f]]> = [
    ["Legal name", f.legalName],
    ["LEI", f.lei],
    ["Entity status", f.entityStatus],
    ["Jurisdiction", f.jurisdiction],
    ["Parent LEI", f.parentLei],
    ["SEC CIK", f.secCik],
  ];
  return (
    <Window title="n0ro.com/verify" accent="#2BD982" caption={`Real registry snapshot · retrieved ${example.retrievedAt.slice(0, 10)} from ${example.sourcesUsed.join(" + ")} · not live monitoring`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="n-mono text-[10px] uppercase tracking-[0.1em] text-[var(--fg-3)]">Matched by {example.matchedBy.toLowerCase()}</p>
          <p className="mt-1 text-[18px] font-semibold tracking-[-0.02em]">{f.legalName.value}</p>
        </div>
        <StatusBadge status={example.verificationStatus} />
      </div>
      <div className="mt-4 overflow-hidden rounded-xl border border-[var(--line-1)]">
        {rows.map(([label, field]) => (
          <div key={label} className="grid grid-cols-[110px_1fr] items-center gap-3 border-b border-[var(--line-1)] px-3 py-2.5 last:border-0 sm:grid-cols-[120px_1fr_auto]">
            <span className="n-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-3)]">{label}</span>
            <span className={`truncate text-[12.5px] ${field.value ? "text-[var(--fg-1)]" : "text-[var(--fg-4)]"}`}>{field.value ?? "Not reported"}</span>
            <span className="col-start-2 flex items-center gap-2 sm:col-start-auto">
              <StatusBadge status={field.status} />
              <span className="n-mono hidden text-[10px] text-[var(--fg-3)] md:inline">{field.source}</span>
            </span>
          </div>
        ))}
      </div>
    </Window>
  );
}

function IntelPreview() {
  return (
    <Window title="n0ro.com/data/intelligence" accent="#9A82FF" caption="Interface preview · answer layers are filled by your own questions">
      <div className="flex h-10 items-center gap-2 rounded-lg border border-[var(--line-2)] bg-[var(--ink-1)] px-3 text-[12.5px] text-[var(--fg-2)]">
        <Search className="h-3.5 w-3.5 text-[var(--fg-3)]" /> What evidence do you have about Microsoft?
      </div>
      <div className="mt-3 space-y-2.5">
        {[
          { k: "Stored evidence · not AI-written", c: "#2BD982", w: ["92%", "80%", "64%"] },
          { k: "AI analysis · cites evidence IDs", c: "#9A82FF", w: ["86%", "58%"] },
          { k: "Unknown / uncertainty", c: "#F5B942", w: ["70%"] },
        ].map((layer) => (
          <div key={layer.k} className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-3.5" style={{ borderLeft: `2px solid ${layer.c}` }}>
            <p className="n-mono text-[9.5px] uppercase tracking-[0.1em]" style={{ color: layer.c }}>{layer.k}</p>
            <div className="mt-2.5 space-y-1.5">{layer.w.map((w, i) => <Bar key={i} w={w} />)}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {["Signals", "Changes", "Trends", "Watchlists"].map((t) => (
          <div key={t} className="rounded-lg border border-[var(--line-1)] bg-[var(--ink-1)] px-2.5 py-2 text-center text-[11px] text-[var(--fg-3)]">{t}</div>
        ))}
      </div>
    </Window>
  );
}
