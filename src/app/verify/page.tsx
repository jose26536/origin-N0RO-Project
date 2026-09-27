import type { Metadata } from "next";
import Link from "next/link";
import VerifyDemo from "./verify-demo";
import exampleProfileJson from "@/lib/noro-data/verify/example-profile.json";
import type { VerifiedProfile } from "@/lib/noro-data/verify/types";
import {
  VERIFY_FREE_LIMIT,
  VERIFY_PAID_CHECKS,
  VERIFY_PAID_MONTHLY_USD,
} from "@/lib/noro-data/verify/types";

const exampleProfile = exampleProfileJson as VerifiedProfile;

export const metadata: Metadata = {
  title: "NORO Verify — evidence-backed company identity",
  description:
    "Give NORO a company name. Get a verified profile with source and confidence on every field. Free: 3 checks. Paid: $39/mo for 50.",
  openGraph: {
    title: "NORO Verify — evidence-backed company identity",
    description:
      "Company identity checks with GLEIF + SEC EDGAR evidence. Free 3 checks · $39/mo for 50.",
    url: "https://n0ro.com/verify",
    siteName: "NORO",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "NORO Verify",
    description: "Evidence-backed company identity. Free 3 · $39/mo for 50.",
  },
};

const SEGMENTS = [
  "Solo / small VC & PE analysts doing diligence by hand",
  "Agencies building target-account research for clients",
  "Small compliance / KYC-adjacent teams without enterprise tooling",
  "Founders who want a short list of accounts they can trust",
];

const SOURCES = [
  {
    name: "GLEIF",
    role: "Legal Entity Identifier records — primary identity source for Verify today",
  },
  {
    name: "SEC EDGAR",
    role: "US issuer CIK / ticker match when a close title exists (single-source, not cross-proven)",
  },
];

export default function VerifyLandingPage() {
  return (
    <div className="verify-root min-h-dvh text-stone-50">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 70% 45% at 50% -10%, rgba(56,189,248,0.16), transparent 55%), radial-gradient(ellipse 50% 40% at 90% 20%, rgba(52,211,153,0.08), transparent 50%), linear-gradient(180deg, #07090d 0%, #0b1018 45%, #05070b 100%)",
        }}
      />
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="font-[family-name:var(--font-instrument)] text-2xl tracking-tight">
          NORO
        </Link>
        <nav className="flex items-center gap-4 text-sm text-stone-400">
          <a href="#pricing" className="hover:text-stone-200">
            Pricing
          </a>
          <a href="#sources" className="hover:text-stone-200">
            Sources
          </a>
          <a
            href="#verify-box"
            className="rounded-lg bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-white"
          >
            Verify a company
          </a>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl px-5 pb-24 sm:px-8">
        <section className="pt-8 sm:pt-12">
          <p className="font-[family-name:var(--font-instrument)] text-5xl leading-[0.95] tracking-tight text-stone-50 sm:text-7xl">
            NORO Verify
          </p>
          <h1 className="mt-5 max-w-3xl text-xl leading-relaxed text-stone-300 sm:text-2xl">
            Give NORO a company name. Get back a verified profile with evidence — not a guess, not a scrape.
          </h1>
          <p className="mt-4 flex flex-wrap gap-2 text-sm">
            <span className="rounded-full border border-white/12 bg-white/[0.03] px-3 py-1 text-stone-300">
              Free · {VERIFY_FREE_LIMIT} checks · no card
            </span>
            <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-sky-100">
              ${VERIFY_PAID_MONTHLY_USD}/mo · {VERIFY_PAID_CHECKS} checks
            </span>
          </p>
          <div id="verify-box" className="mt-8 scroll-mt-24">
            <VerifyDemo exampleProfile={exampleProfile} />
          </div>
        </section>

        <section className="mt-20 grid gap-10 border-t border-white/8 pt-12 lg:grid-cols-2">
          <div>
            <h2 className="font-[family-name:var(--font-instrument)] text-3xl">How it works</h2>
            <ol className="mt-5 space-y-4 text-stone-300">
              <li>
                <span className="font-mono text-xs text-sky-300">01</span> — You give a name.
              </li>
              <li>
                <span className="font-mono text-xs text-sky-300">02</span> — NORO checks official registries
                and resolves the entity.
              </li>
              <li>
                <span className="font-mono text-xs text-sky-300">03</span> — You get facts with status, source,
                and retrieval date on every field.
              </li>
            </ol>
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-instrument)] text-3xl">Why trust it</h2>
            <p className="mt-5 text-stone-300">
              Verification status is the headline, not a footnote. When a parent is missing, NORO marks it{" "}
              <span className="font-mono text-xs text-orange-200">REPORTED_NOT_PROVEN</span>. When several
              legal-name matches collide, you see{" "}
              <span className="font-mono text-xs text-amber-200">AMBIGUOUS</span> and pick the entity — NORO
              will not invent a merge.
            </p>
          </div>
        </section>

        <section id="sources" className="mt-16 border-t border-white/8 pt-12">
          <h2 className="font-[family-name:var(--font-instrument)] text-3xl">Sources in this product</h2>
          <p className="mt-3 max-w-3xl text-stone-400">
            Verify queries these registries directly. Other NORO Data sources (Companies House, Wikidata,
            OpenAlex) exist in the broader platform but are not claimed here until this path uses them.
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {SOURCES.map((s) => (
              <li key={s.name} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4">
                <p className="font-medium text-stone-100">{s.name}</p>
                <p className="mt-1 text-sm text-stone-400">{s.role}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16 border-t border-white/8 pt-12">
          <h2 className="font-[family-name:var(--font-instrument)] text-3xl">Who it is for</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {SEGMENTS.map((line) => (
              <li
                key={line}
                className="rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3 text-sm text-stone-300"
              >
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section id="pricing" className="mt-16 border-t border-white/8 pt-12">
          <h2 className="font-[family-name:var(--font-instrument)] text-3xl">Pricing</h2>
          <p className="mt-2 text-stone-400">Two options. Nothing else.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-black/25 p-6">
              <p className="text-xs uppercase tracking-[0.16em] text-stone-500">Free</p>
              <p className="mt-2 font-[family-name:var(--font-instrument)] text-4xl">$0</p>
              <p className="mt-3 text-sm text-stone-300">
                {VERIFY_FREE_LIMIT} company checks total. No card. Lifetime soft limit (browser cookie — clearing
                cookies can reset it; this is an accepted free-tier soft limit, not a security boundary).
              </p>
            </div>
            <div className="rounded-2xl border border-sky-400/25 bg-sky-400/5 p-6">
              <p className="text-xs uppercase tracking-[0.16em] text-sky-300/80">NORO Verify</p>
              <p className="mt-2 font-[family-name:var(--font-instrument)] text-4xl">
                ${VERIFY_PAID_MONTHLY_USD}
                <span className="text-lg text-stone-400">/mo</span>
              </p>
              <p className="mt-3 text-sm text-stone-300">
                {VERIFY_PAID_CHECKS} checks per billing month. Same evidence-backed profile as free — higher
                volume. Saved profiles, CSV export, and watchlists are on the roadmap and not claimed live
                yet.
              </p>
              <a
                href="#verify-box"
                className="mt-5 inline-flex rounded-lg bg-stone-50 px-4 py-2 text-xs font-semibold text-stone-950"
              >
                Verify a company
              </a>
            </div>
          </div>
        </section>

        <section id="faq" className="mt-16 border-t border-white/8 pt-12">
          <h2 className="font-[family-name:var(--font-instrument)] text-3xl">FAQ</h2>
          <dl className="mt-6 space-y-6 text-stone-300">
            <div>
              <dt className="font-medium text-stone-100">Is this scraped?</dt>
              <dd className="mt-1 text-sm text-stone-400">
                No — official registries only for this product path (GLEIF and SEC EDGAR today). Not LinkedIn,
                TikTok, or other scrape-first products.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-stone-100">How fresh is the data?</dt>
              <dd className="mt-1 text-sm text-stone-400">
                Per field. Each result shows the source and the retrieval timestamp inline — not hidden in a
                tooltip.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-stone-100">Can I check any company?</dt>
              <dd className="mt-1 text-sm text-stone-400">
                Legal-entity identity and registration facts in scope. Funding rounds, hiring signals, and
                personal contacts are out of scope for this offer.
              </dd>
            </div>
          </dl>
        </section>

        <section className="mt-16 rounded-2xl border border-sky-400/20 bg-sky-400/5 px-6 py-10 text-center">
          <p className="font-[family-name:var(--font-instrument)] text-3xl text-stone-50">
            Verify a company in under a minute
          </p>
          <p className="mx-auto mt-2 max-w-lg text-sm text-stone-400">
            Free {VERIFY_FREE_LIMIT} checks · ${VERIFY_PAID_MONTHLY_USD}/mo for {VERIFY_PAID_CHECKS}. No signup
            wall for the first result.
          </p>
          <a
            href="#verify-box"
            className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-stone-50 px-6 text-sm font-semibold text-stone-950"
          >
            Verify a company
          </a>
        </section>
      </main>

      <footer className="border-t border-white/8 py-8 text-center text-xs text-stone-500">
        NORO Verify · evidence over volume · <Link href="/">n0ro.com</Link>
      </footer>
    </div>
  );
}
