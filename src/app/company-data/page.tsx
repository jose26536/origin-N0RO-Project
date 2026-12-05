import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/n0ro/SiteHeader";
import { SiteFooter } from "@/components/n0ro/SiteFooter";
import {
  listCompanyDataDatasets,
  publicDatasetCatalogEntry,
} from "@/lib/noro-data/company-data/datasets";
import { COMPANY_DATA_PRICING_DRAFT } from "@/lib/noro-data/company-data/pricing-draft";

export const metadata: Metadata = {
  title: "N0RO Company Data — N0RO Contractor Intelligence",
  description:
    "A curated directory of active home improvement contractors, with business identity, address, and available business phone data. Listing from $299/month. Purchase disabled until approved.",
};

const corpusFacts = [
  "Company registry search with provenance on every row",
  "N0RO Contractor Intelligence — curated active contractor directory",
  "Business phones are paid-access-only — not publicly redistributed",
  "Purchase and live checkout stay off until source terms are confirmed and you approve",
];

export default function CompanyDataLandingPage() {
  const draft = COMPANY_DATA_PRICING_DRAFT;
  const datasets = listCompanyDataDatasets().map((d) =>
    publicDatasetCatalogEntry(d, draft.livePayments),
  );

  return (
    <div className="min-h-dvh bg-[var(--ink-1)] text-[var(--fg-1)]">
      <SiteHeader />

      <main className="n-container pb-24 pt-14">
        <p className="n-eyebrow">Company data · Dataset listings</p>
        <h1 className="n-h1 mt-4 max-w-3xl text-[clamp(2.4rem,5vw,3.6rem)] leading-[1.05]">
          {draft.headline}
        </h1>
        <p className="n-lede mt-6 max-w-2xl text-[var(--fg-2)]">{draft.supporting}</p>

        <div className="mt-10 flex flex-wrap gap-3">
          {draft.spendOptionsUsd.map((usd) => (
            <a
              key={usd}
              href={`mailto:${draft.enterprise.contactEmail}?subject=${encodeURIComponent(
                `Contact data spend ~$${usd}/mo — Company Data API`,
              )}`}
              className="n-btn n-btn--secondary"
            >
              ~${usd.toLocaleString()}/mo
            </a>
          ))}
          <a
            href={`mailto:${draft.enterprise.contactEmail}?subject=${encodeURIComponent(
              "Contact data spend — other amount",
            )}`}
            className="n-btn n-btn--ghost border border-dashed border-[var(--line-2)]"
          >
            Another amount
          </a>
        </div>

        <section className="mt-16" id="datasets">
          <p className="n-eyebrow">Datasets</p>
          <h2 className="n-h2 mt-3">Curated data products</h2>
          <p className="mt-3 max-w-2xl text-sm text-[var(--fg-3)]">
            Curated N0RO data products with coverage, field availability, and pricing. Purchase remains
            disabled until source terms and redistribution requirements are confirmed.
          </p>
          <div className="mt-8 space-y-6">
            {datasets.map((ds) => (
              <article key={ds.id} className="n-card n-card--raised overflow-hidden" data-dataset-id={ds.id} data-product="noro-contractor-intelligence">
                <div className="flex flex-wrap items-start justify-between gap-6 border-b border-[var(--line-1)] p-6 sm:p-7">
                  <div className="max-w-2xl">
                    <p className="n-eyebrow text-[#9A82FF]">Dataset</p>
                    <h3 className="mt-2 text-[24px] font-semibold tracking-[-0.025em]">{ds.title}</h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-[var(--fg-2)]">{ds.shortDescription}</p>
                  </div>
                  <div className="text-right">
                    <p className="flex items-baseline justify-end gap-1"><span className="text-[36px] font-semibold tracking-[-0.04em]">${ds.pricing.monthlyUsd}</span><span className="text-[13px] text-[var(--fg-3)]">/ month</span></p>
                    <p className="n-status n-status--reported mt-2">List price · purchase disabled</p>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-px bg-[var(--line-1)] lg:grid-cols-4">
                  {[
                    ["Active records", ds.coverage.activeRecords.toLocaleString("en-US")],
                    ["With business phone", ds.coverage.withOrganizationPhone.toLocaleString("en-US")],
                    ["Directory as of", ds.coverage.asOf],
                    ["Coverage", ds.coverage.geography],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-[var(--ink-2)] px-6 py-5">
                      <dt className="n-mono text-[10.5px] uppercase tracking-[0.1em] text-[var(--fg-3)]">{k}</dt>
                      <dd className="mt-1.5 text-[15px] font-semibold tabular-nums">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="grid gap-6 p-6 sm:p-7 lg:grid-cols-[1.3fr_1fr]">
                  <div className="n-table-wrap">
                    <table className="n-table">
                      <thead><tr><th>Field</th><th>Availability</th><th>Notes</th></tr></thead>
                      <tbody>
                        {ds.fields.map((f) => (
                          <tr key={f.name}>
                            <td className="n-mono text-[12px]">{f.name}</td>
                            <td><span className={`n-status ${f.availability === "included" ? "n-status--official" : f.availability.includes("paid") ? "n-status--single" : "n-status--missing"}`}>{f.availability.replaceAll("_", " ")}</span></td>
                            <td className="text-[12.5px] text-[var(--fg-3)]">{f.notes ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="space-y-4">
                    <div className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-1)] p-5">
                      <p className="n-eyebrow">Limitations</p>
                      <ul className="mt-3 space-y-2 text-[13px] text-[var(--fg-2)]">
                        {ds.limitations.map((item) => <li key={item} className="flex gap-2"><span className="text-[var(--fg-4)]" aria-hidden>—</span><span>{item}</span></li>)}
                      </ul>
                    </div>
                    <p className="text-[12px] leading-relaxed text-[var(--fg-4)]">{ds.legal.notice}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line-1)] bg-[var(--ink-1)] px-6 py-4 sm:px-7">
                  <button type="button" disabled aria-disabled="true" title={ds.commercial.blockedReason} className="n-btn n-btn--secondary n-btn--sm">
                    Buy ${ds.pricing.monthlyUsd}/mo — purchase disabled
                  </button>
                  <a href={`mailto:${ds.commercial.purchaseContactEmail}?subject=${encodeURIComponent(`${ds.title} — inquiry`)}`} className="n-btn n-btn--light n-btn--sm">
                    Email {ds.commercial.purchaseContactEmail}
                  </a>
                  <p className="w-full text-[12px] text-[var(--fg-3)] sm:w-auto sm:flex-1">{ds.commercial.blockedReason}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h2 className="n-h2">API plans (not live checkout)</h2>
          <p className="mt-3 max-w-2xl text-sm text-[var(--fg-3)]">
            Platform tiers for registry search. Niche products are priced separately above.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {draft.tiers.map((tier) => (
              <article key={tier.id} className="n-card p-6">
                <p className="n-eyebrow text-[#9A82FF]">{tier.id}</p>
                <p className="mt-3 text-3xl font-semibold">
                  ${tier.monthlyUsd}
                  <span className="text-sm font-normal text-[var(--fg-4)]">/month</span>
                </p>
                <p className="mt-3 text-sm text-[var(--fg-2)]">{tier.summary}</p>
                <ul className="mt-5 space-y-2 text-sm text-[var(--fg-3)]">
                  <li>{tier.credits.toLocaleString()} request credits / month</li>
                  <li>Up to {tier.ratePerMinute} requests / minute</li>
                </ul>
              </article>
            ))}
          </div>

          <aside className="n-frame mt-8 p-6">
            <h3 className="text-[18px] font-semibold text-[#2BD982]">{draft.enterprise.label}</h3>
            <p className="mt-2 max-w-2xl text-sm text-[var(--fg-2)]">{draft.enterprise.note}</p>
            <a
              href={`mailto:${draft.enterprise.contactEmail}`}
              className="noro-btn noro-btn-primary mt-5 inline-flex"
            >
              Email {draft.enterprise.contactEmail}
            </a>
          </aside>
        </section>

        <section className="mt-16 grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="n-h2">What you get</h2>
            <ul className="mt-5 space-y-3 text-sm text-[var(--fg-2)]">
              {corpusFacts.map((fact) => (
                <li key={fact} className="flex gap-2">
                  <span className="text-[#00C853]" aria-hidden>
                    ✓
                  </span>
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="n-h2">What we do not claim</h2>
            <ul className="mt-5 space-y-3 text-sm text-[var(--fg-3)]">
              {draft.exclusions.map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden>—</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="n-panel mt-16 p-6">
          <h2 className="n-h3">API access</h2>
          <p className="mt-3 text-sm text-[var(--fg-3)]">
            Public catalog needs no auth. Company search requires an API key.
          </p>
          <pre className="n-code mt-4 overflow-x-auto">
{`GET /api/v1/company-data/datasets
GET /api/v1/company-data/companies?dataset=noro_contractor_intelligence&q=example
Authorization: Bearer noro_…
POST /api/v1/company-data/datasets/noro_contractor_intelligence/purchase
→ 403 purchase_disabled until source terms confirmed and live checkout approved`}
          </pre>
          <p className="mt-4 text-sm text-[var(--fg-3)]">
            Pair with <Link href="/verify" className="text-[#9A82FF] hover:text-white">N0RO Verify</Link> for
            identity checks. Matches are provenance-backed — never mailbox-verified contacts.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
