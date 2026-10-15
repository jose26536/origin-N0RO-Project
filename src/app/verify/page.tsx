import { LaunchOffer } from "@/components/noro-data/LaunchOffer";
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
import { VERIFY_PRODUCT } from "@/lib/noro-data/architecture";
import { AskAiTrigger } from "@/components/noro-data/AskAiAssistant";
import { AiNativeBadge } from "@/components/noro-data/AiNativeBadge";
import { ProductNavLinks } from "@/components/noro-data/ProductNavLinks";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";

const exampleProfile = exampleProfileJson as VerifiedProfile;

export const metadata: Metadata = {
  title: "NORO Verify — evidence-backed company identity",
  description:
    "Give NORO a company name. Get a verified profile with source and confidence on every field. $39/mo · 2-day trial · card required.",
  openGraph: {
    title: "NORO Verify — evidence-backed company identity",
    description:
      "Company identity checks with GLEIF + SEC EDGAR evidence. $39/mo · 2-day trial · card required.",
    url: "https://n0ro.com/verify",
    siteName: "NORO",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "NORO Verify",
    description: "Evidence-backed company identity. $39/mo · 2-day trial · card required.",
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
    <div className="marketing-root min-h-dvh text-white">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 70% 45% at 50% -10%, rgba(124,92,255,0.18), transparent 55%), radial-gradient(ellipse 50% 40% at 90% 20%, rgba(0,217,255,0.08), transparent 50%), linear-gradient(180deg, #0A0E1F 0%, #050609 55%, #0A0E1F 100%)",
        }}
      />
      <header
        className="sticky top-0 z-40 border-b bg-[#050609]/88 backdrop-blur-xl"
        style={{ borderColor: "rgba(124,92,255,0.1)" }}
      >
        <div className="mx-auto flex h-[4.25rem] w-full max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="shrink-0">
            <NoroWordmark size={30} className="[&>span:last-child]:text-[18px]" />
          </Link>
          <div className="hidden lg:block">
            <ProductNavLinks />
          </div>
          <nav className="flex items-center gap-2 text-sm sm:gap-3">
            <AskAiTrigger className="hidden sm:inline-flex" />
            <AiNativeBadge size="sm" className="hidden xl:inline-flex" />
            <a href="#sources" className="hidden text-[13px] font-medium text-[#A8AABC] hover:text-white md:inline">
              Sources
            </a>
            <a href="#verify-box" className="noro-btn noro-btn-primary !min-h-10 text-[13px]">
              Verify a Company
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-6 pb-24 sm:px-8">
        <section className="pt-12 sm:pt-16">
          <div className="flex flex-wrap items-center gap-3">
            <p className="noro-caption" style={{ color: VERIFY_PRODUCT.accent }}>
              {VERIFY_PRODUCT.name}
            </p>
            <AiNativeBadge size="sm" />
          </div>
          <h1 className="noro-type-h1 mt-4 max-w-3xl">
            {VERIFY_PRODUCT.title}
            <span className="mt-2 block bg-[linear-gradient(90deg,#F8F9FB,#00C853,#00D9FF)] bg-clip-text text-transparent">
              {VERIFY_PRODUCT.subtitle}
            </span>
          </h1>
          <p className="noro-type-body-l mt-5 max-w-2xl">
            Give NORO a company name. Get a verified profile with evidence — not a guess, not a scrape.
          </p>
          <p className="mt-4 flex flex-wrap gap-2 text-sm">
            <span className="noro-chip noro-chip-inactive">
              $0 today · 2-day trial · card required
            </span>
            <span className="noro-chip noro-chip-official">
              Then ${VERIFY_PAID_MONTHLY_USD}/mo · {VERIFY_PAID_CHECKS} checks
            </span>
          </p>
          <div id="verify-box" className="mx-auto mt-10 max-w-[700px] scroll-mt-24">
            <LaunchOffer product="verify" />
            <VerifyDemo exampleProfile={exampleProfile} />
          </div>
        </section>

        <section className="mt-20 grid gap-10 border-t border-[rgba(124,92,255,0.1)] pt-12 lg:grid-cols-2">
          <div>
            <h2 className="text-[2rem] font-semibold leading-[1.3] text-white">How it works</h2>
            <ol className="mt-5 space-y-4 text-[#A8AABC]">
              <li>
                <span className="font-mono text-xs text-[#00D9FF]">01</span> — You give a name.
              </li>
              <li>
                <span className="font-mono text-xs text-[#00D9FF]">02</span> — NORO checks official
                registries and resolves the entity.
              </li>
              <li>
                <span className="font-mono text-xs text-[#00D9FF]">03</span> — You get facts with
                status, source, and retrieval date on every field.
              </li>
            </ol>
          </div>
          <div>
            <h2 className="text-[2rem] font-semibold leading-[1.3] text-white">Why trust it</h2>
            <p className="mt-5 text-[#A8AABC]">
              Verification status is the headline, not a footnote. When a parent is missing, NORO
              marks it{" "}
              <span className="noro-chip noro-chip-ambiguous align-middle">Ambiguous</span>. When
              several legal-name matches collide, you pick the entity — NORO will not invent a merge.
            </p>
          </div>
        </section>

        <section id="sources" className="mt-16 border-t border-[rgba(124,92,255,0.1)] pt-12">
          <h2 className="text-[2rem] font-semibold leading-[1.3] text-white">Sources in this product</h2>
          <p className="mt-3 max-w-3xl text-[#A8AABC]">
            Verify queries these registries directly. Other NORO Data sources exist in the broader
            platform but are not claimed here until this path uses them.
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {SOURCES.map((s) => (
              <li key={s.name} className="noro-card p-5">
                <p className="font-semibold text-white">{s.name}</p>
                <p className="mt-2 text-sm text-[#A8AABC]">{s.role}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16 border-t border-[rgba(124,92,255,0.1)] pt-12">
          <h2 className="text-[2rem] font-semibold leading-[1.3] text-white">Who it is for</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {SEGMENTS.map((line) => (
              <li key={line} className="noro-glass rounded-xl px-4 py-3 text-sm text-[#A8AABC]">
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section id="pricing" className="mt-16 border-t border-[rgba(124,92,255,0.1)] pt-12">
          <h2 className="text-[2rem] font-semibold leading-[1.3] text-white">Pricing</h2>
          <p className="mt-2 text-[#A8AABC]">
            Live Stripe price. $0 today · 2-day free trial · Card required · Then monthly unless
            canceled.
          </p>
          <div className="mt-6 grid max-w-md gap-4">
            <div
              className="noro-card p-6"
              style={{
                borderColor: "rgba(124,92,255,0.45)",
                boxShadow: "0 0 24px rgba(124,92,255,0.2)",
              }}
            >
              <p className="noro-caption text-[#00D9FF]">NORO Verify</p>
              <p className="mt-2 text-[2.5rem] font-bold text-white">
                ${VERIFY_PAID_MONTHLY_USD}
                <span className="text-lg font-normal text-[#6E7281]">/mo</span>
              </p>
              <p className="mt-3 text-sm text-[#A8AABC]">
                {VERIFY_PAID_CHECKS} checks per billing month after trial. Evidence-backed profile with
                source and confidence on every field.
              </p>
              <p className="mt-2 text-xs text-[#6E7281]">
                In-product you may get up to {VERIFY_FREE_LIMIT} registry checks before subscribing; card
                required for the 2-day trial and for paid allowance after that.
              </p>
              <a href="/data/billing?product=verify#verify" className="noro-btn noro-btn-primary mt-5">
                Start Free Trial
              </a>
            </div>
          </div>
        </section>

        <section id="faq" className="mt-16 border-t border-[rgba(124,92,255,0.1)] pt-12">
          <h2 className="text-[2rem] font-semibold leading-[1.3] text-white">FAQ</h2>
          <dl className="mt-6 space-y-6 text-[#A8AABC]">
            <div>
              <dt className="font-medium text-white">Is this scraped?</dt>
              <dd className="mt-1 text-sm">
                No — official registries only for this product path (GLEIF and SEC EDGAR today).
              </dd>
            </div>
            <div>
              <dt className="font-medium text-white">How fresh is the data?</dt>
              <dd className="mt-1 text-sm">
                Per field. Each result shows the source and the retrieval timestamp inline.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-white">Can I check any company?</dt>
              <dd className="mt-1 text-sm">
                Legal-entity identity and registration facts in scope. Funding rounds, hiring signals,
                and personal contacts are out of scope for this offer.
              </dd>
            </div>
          </dl>
        </section>

        <section
          className="mt-16 rounded-2xl px-6 py-10 text-center"
          style={{
            border: "1px solid rgba(124,92,255,0.25)",
            background:
              "linear-gradient(135deg, rgba(124,92,255,0.14), rgba(17,22,41,0.9) 55%, rgba(0,217,255,0.08))",
          }}
        >
          <p className="text-[2rem] font-semibold text-white">Verify a company in under a minute</p>
          <p className="mx-auto mt-2 max-w-lg text-sm text-[#A8AABC]">
            $0 today · 2-day trial · Card required · Then ${VERIFY_PAID_MONTHLY_USD}/mo for{" "}
            {VERIFY_PAID_CHECKS} checks unless canceled.
          </p>
          <a href="#verify-box" className="noro-btn noro-btn-primary mt-6">
            Verify a Company
          </a>
        </section>
      </main>

      <footer className="border-t border-[rgba(124,92,255,0.1)] py-8 text-center text-xs text-[#6E7281]">
        NORO Verify · evidence over volume · <Link href="/">n0ro.com</Link>
      </footer>
    </div>
  );
}
