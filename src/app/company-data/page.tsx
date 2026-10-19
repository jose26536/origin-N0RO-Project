import type { Metadata } from "next";
import Link from "next/link";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import { COMPANY_DATA_PRICING_DRAFT } from "@/lib/noro-data/company-data/pricing-draft";

export const metadata: Metadata = {
  title: "N0RO Company Data API — how much are you spending on contact data?",
  description:
    "Company registry API with provenance. Draft plans at $250, $500, $1,500/month. Enterprise from $599/month — contact@n0ro.com. Live payments not enabled.",
};

const corpusFacts = [
  "8.1M+ US legal-entity records in the local registry corpus (NY, FL, SEC tickers)",
  "0 email / phone / named-contact fields in that registry corpus (measured)",
  "Every response carries source URL, licence id, and timestamps",
  "API keys are revocable; usage is metered against the existing N0RO API product until dedicated Stripe prices are approved",
];

export default function CompanyDataLandingPage() {
  const draft = COMPANY_DATA_PRICING_DRAFT;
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
{`GET /api/v1/company-data/companies?q=wandering%20fox&limit=5
Authorization: Bearer noro_…`}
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
