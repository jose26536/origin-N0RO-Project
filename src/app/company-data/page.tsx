import type { Metadata } from "next";
import Link from "next/link";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import {
  listCompanyDataDatasets,
  publicDatasetCatalogEntry,
} from "@/lib/noro-data/company-data/datasets";
import { COMPANY_DATA_PRICING_DRAFT } from "@/lib/noro-data/company-data/pricing-draft";

export const metadata: Metadata = {
  title: "N0RO Company Data API — how much are you spending on contact data?",
  description:
    "Company registry API with provenance plus discoverable niche datasets. Draft plans at $250, $500, $1,500/month. Enterprise from $599/month — contact@n0ro.com. Live payments and NYC phone redistribution not enabled.",
};

const corpusFacts = [
  "8.1M+ US legal-entity records in the local registry corpus (NY, FL, SEC tickers)",
  "Discoverable niche: NYC Active Home Improvement Contractors (metadata + identity search)",
  "Every response carries source URL, licence id, and timestamps",
  "API keys are revocable; niche phone redistribution and live checkout stay gated until approved",
];

export default function CompanyDataLandingPage() {
  const draft = COMPANY_DATA_PRICING_DRAFT;
  const datasets = listCompanyDataDatasets().map(publicDatasetCatalogEntry);

  return (
    <div className="marketing-root min-h-dvh text-white">
      <header className="mx-auto flex max-w-[1100px] items-center justify-between px-6 py-6 sm:px-10">
        <Link href="/" aria-label="N0RO home">
          <NoroWordmark className="h-7 w-auto" />
        </Link>
        <nav className="flex items-center gap-5 text-sm text-[#A8AABC]">
          <Link href="/verify" className="hover:text-white">
            Verify
          </Link>
          <Link href="/data/api" className="hover:text-white">
            API console
          </Link>
          <a href={`mailto:${draft.enterprise.contactEmail}`} className="noro-btn noro-btn-primary !px-4 !py-2 text-sm">
            Enterprise
          </a>
        </nav>
      </header>

      <main className="mx-auto max-w-[1100px] px-6 pb-24 sm:px-10">
        <p className="noro-caption">Company Data API · draft commercial</p>
        <h1 className="noro-type-h1 mt-4 max-w-3xl text-[clamp(2.4rem,5vw,3.6rem)] leading-[1.05]">
          {draft.headline}
        </h1>
        <p className="noro-type-body-l mt-6 max-w-2xl text-[#C8CBD8]">{draft.supporting}</p>

        <div className="mt-10 flex flex-wrap gap-3">
          {draft.spendOptionsUsd.map((usd) => (
            <a
              key={usd}
              href={`mailto:${draft.enterprise.contactEmail}?subject=${encodeURIComponent(
                `Contact data spend ~$${usd}/mo — Company Data API`,
              )}`}
              className="rounded-md border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:border-[#7C5CFF]/60 hover:bg-white/10"
            >
              ~${usd.toLocaleString()}/mo
            </a>
          ))}
          <a
            href={`mailto:${draft.enterprise.contactEmail}?subject=${encodeURIComponent(
              "Contact data spend — other amount",
            )}`}
            className="rounded-md border border-dashed border-white/20 px-5 py-3 text-sm text-[#A8AABC] hover:text-white"
          >
            Another amount
          </a>
        </div>

        <section className="mt-16" id="datasets">
          <h2 className="noro-type-h2">Niche datasets</h2>
          <p className="mt-3 max-w-2xl text-sm text-[#A8AABC]">
            Discoverable product listings with measured coverage and source attribution. Paid access and
            public phone distribution remain disabled until commercial redistribution rights are confirmed.
          </p>
          <div className="mt-8 space-y-6">
            {datasets.map((ds) => (
              <article
                key={ds.id}
                className="rounded-xl border border-white/10 bg-[#12141C] p-6"
                data-dataset-id={ds.id}
              >
                <p className="text-xs uppercase tracking-[0.14em] text-[#7C5CFF]">Dataset listing</p>
                <h3 className="mt-2 text-2xl font-semibold">{ds.title}</h3>
                <p className="mt-3 max-w-3xl text-sm text-[#C8CBD8]">{ds.shortDescription}</p>

                <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-[#6E7281]">Active records</dt>
                    <dd className="mt-1 text-white">{ds.coverage.activeRecords.toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7281]">SOURCE_CONFIRMED phones (scratch)</dt>
                    <dd className="mt-1 text-white">
                      {ds.coverage.withSourceConfirmedPhone.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7281]">Snapshot</dt>
                    <dd className="mt-1 text-white">{ds.coverage.measuredAt}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7281]">Source update</dt>
                    <dd className="mt-1 text-white">{ds.source.updateFrequency}</dd>
                  </div>
                </dl>

                <p className="mt-5 text-sm text-[#A8AABC]">
                  Source:{" "}
                  <a href={ds.source.sourceUrl} className="text-[#7C5CFF] hover:text-white" rel="noreferrer">
                    {ds.source.publisher}
                  </a>{" "}
                  · dataset <code className="text-[#D4D7E3]">{ds.source.datasetId}</code> ·{" "}
                  {ds.source.licenceNote}
                </p>

                <div className="mt-5 grid gap-6 lg:grid-cols-2">
                  <div>
                    <h4 className="text-sm font-medium text-white">Field availability</h4>
                    <ul className="mt-3 space-y-2 text-sm text-[#A8AABC]">
                      {ds.fields.map((f) => (
                        <li key={f.name}>
                          <span className="text-[#D4D7E3]">{f.name}</span> — {f.availability.replaceAll("_", " ")}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-white">Limitations</h4>
                    <ul className="mt-3 space-y-2 text-sm text-[#A8AABC]">
                      {ds.limitations.slice(0, 4).map((item) => (
                        <li key={item} className="flex gap-2">
                          <span aria-hidden>—</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    title={ds.commercial.blockedReason}
                    className="cursor-not-allowed rounded-md border border-white/10 bg-white/5 px-5 py-3 text-sm text-[#6E7281]"
                  >
                    Purchase unavailable
                  </button>
                  <a
                    href={`mailto:${ds.commercial.purchaseContactEmail}?subject=${encodeURIComponent(
                      `${ds.title} — pilot inquiry (sales gated)`,
                    )}`}
                    className="rounded-md border border-white/15 px-5 py-3 text-sm text-white hover:border-[#7C5CFF]/60"
                  >
                    Email {ds.commercial.purchaseContactEmail}
                  </a>
                  <p className="w-full text-xs text-[#6E7281] sm:w-auto sm:flex-1">
                    {ds.commercial.blockedReason}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h2 className="noro-type-h2">Proposed plans (not live checkout)</h2>
          <p className="mt-3 max-w-2xl text-sm text-[#A8AABC]">
            Live Stripe payments remain gated. These tiers are a commercial proposal based on measured
            registry size and local query cost — not a promise of contact-provider coverage.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {draft.tiers.map((tier) => (
              <article key={tier.id} className="rounded-xl border border-white/10 bg-[#12141C] p-6">
                <p className="text-xs uppercase tracking-[0.14em] text-[#7C5CFF]">{tier.id}</p>
                <p className="mt-3 text-3xl font-semibold">
                  ${tier.monthlyUsd}
                  <span className="text-sm font-normal text-[#6E7281]">/month</span>
                </p>
                <p className="mt-3 text-sm text-[#C8CBD8]">{tier.summary}</p>
                <ul className="mt-5 space-y-2 text-sm text-[#A8AABC]">
                  <li>{tier.credits.toLocaleString()} request credits / month</li>
                  <li>Up to {tier.ratePerMinute} requests / minute</li>
                </ul>
              </article>
            ))}
          </div>

          <aside className="mt-8 rounded-xl border border-[#00C853]/35 bg-[#0d1a12] p-6">
            <h3 className="text-xl font-semibold text-[#00C853]">{draft.enterprise.label}</h3>
            <p className="mt-2 max-w-2xl text-sm text-[#C8CBD8]">{draft.enterprise.note}</p>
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
            <h2 className="noro-type-h2">What the measured corpus supports</h2>
            <ul className="mt-5 space-y-3 text-sm text-[#C8CBD8]">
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
            <h2 className="noro-type-h2">What we do not claim</h2>
            <ul className="mt-5 space-y-3 text-sm text-[#A8AABC]">
              {draft.exclusions.map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden>—</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-16 rounded-xl border border-white/10 p-6">
          <h2 className="noro-type-h3">Local API (development)</h2>
          <p className="mt-3 text-sm text-[#A8AABC]">
            Documented at <code className="text-[#D4D7E3]">reports/noro-company-data/API.md</code>. Example:
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg bg-black/40 p-4 text-xs text-[#D4D7E3]">
{`GET /api/v1/company-data/datasets
GET /api/v1/company-data/companies?dataset=nyc_active_home_improvement_contractor&q=example
Authorization: Bearer noro_…
POST /api/v1/company-data/datasets/nyc_active_home_improvement_contractor/purchase
→ 403 purchase_disabled until redistribution rights confirmed`}
          </pre>
          <p className="mt-4 text-sm text-[#A8AABC]">
            Pair with <Link href="/verify" className="text-[#7C5CFF] hover:text-white">N0RO Verify</Link> for
            GLEIF/SEC identity checks. Registry matches attach as <code>registryCandidates</code> with{" "}
            <code>SINGLE_SOURCE</code> status — never as mailbox-verified contacts.
          </p>
        </section>
      </main>
    </div>
  );
}
