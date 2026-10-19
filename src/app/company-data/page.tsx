import type { Metadata } from "next";
import Link from "next/link";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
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
        <p className="noro-caption">Company Data · N0RO products</p>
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
          <h2 className="noro-type-h2">Products</h2>
          <p className="mt-3 max-w-2xl text-sm text-[#A8AABC]">
            Curated N0RO data products with coverage, field availability, and pricing. Purchase remains
            disabled until source terms and redistribution requirements are confirmed.
          </p>
          <div className="mt-8 space-y-6">
            {datasets.map((ds) => (
              <article
                key={ds.id}
                className="rounded-xl border border-white/10 bg-[#12141C] p-6"
                data-dataset-id={ds.id}
                data-product="noro-contractor-intelligence"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.14em] text-[#7C5CFF]">N0RO product</p>
                    <h3 className="mt-2 text-2xl font-semibold">{ds.title}</h3>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-semibold">
                      ${ds.pricing.monthlyUsd}
                      <span className="text-sm font-normal text-[#6E7281]">/month</span>
                    </p>
                    <p className="mt-1 text-xs text-[#6E7281]">List price · purchase disabled</p>
                  </div>
                </div>
                <p className="mt-3 max-w-3xl text-sm text-[#C8CBD8]">{ds.shortDescription}</p>

                <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-[#6E7281]">Active records</dt>
                    <dd className="mt-1 text-white">{ds.coverage.activeRecords.toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7281]">With business phone</dt>
                    <dd className="mt-1 text-white">
                      {ds.coverage.withOrganizationPhone.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7281]">Directory as of</dt>
                    <dd className="mt-1 text-white">{ds.coverage.asOf}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7281]">Coverage</dt>
                    <dd className="mt-1 text-white">{ds.coverage.geography}</dd>
                  </div>
                </dl>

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
                      {ds.limitations.map((item) => (
                        <li key={item} className="flex gap-2">
                          <span aria-hidden>—</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <p className="mt-5 text-xs leading-relaxed text-[#6E7281]">{ds.legal.notice}</p>

                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    title={ds.commercial.blockedReason}
                    className="cursor-not-allowed rounded-md border border-white/10 bg-white/5 px-5 py-3 text-sm text-[#6E7281]"
                  >
                    Buy ${ds.pricing.monthlyUsd}/mo — purchase disabled
                  </button>
                  <a
                    href={`mailto:${ds.commercial.purchaseContactEmail}?subject=${encodeURIComponent(
                      `${ds.title} — inquiry`,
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
          <h2 className="noro-type-h2">API plans (not live checkout)</h2>
          <p className="mt-3 max-w-2xl text-sm text-[#A8AABC]">
            Platform tiers for registry search. Niche products are priced separately above.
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
            <h2 className="noro-type-h2">What you get</h2>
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
          <h2 className="noro-type-h3">API access</h2>
          <p className="mt-3 text-sm text-[#A8AABC]">
            Public catalog needs no auth. Company search requires an API key.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg bg-black/40 p-4 text-xs text-[#D4D7E3]">
{`GET /api/v1/company-data/datasets
GET /api/v1/company-data/companies?dataset=noro_contractor_intelligence&q=example
Authorization: Bearer noro_…
POST /api/v1/company-data/datasets/noro_contractor_intelligence/purchase
→ 403 purchase_disabled until source terms confirmed and live checkout approved`}
          </pre>
          <p className="mt-4 text-sm text-[#A8AABC]">
            Pair with <Link href="/verify" className="text-[#7C5CFF] hover:text-white">N0RO Verify</Link> for
            identity checks. Matches are provenance-backed — never mailbox-verified contacts.
          </p>
        </section>
      </main>
    </div>
  );
}
