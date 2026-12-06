import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, ScanSearch } from "lucide-react";
import { SiteHeader } from "@/components/n0ro/SiteHeader";
import { SiteFooter } from "@/components/n0ro/SiteFooter";
import { LogoStage3D } from "@/components/n0ro/LogoStage3D";
import { ProductIcon, StatusBadge } from "@/components/n0ro/brand";
import { PRODUCT_NAV } from "@/lib/noro-data/product-nav";
import { LAUNCH_OFFERS } from "@/lib/noro-data/launch-offers";
import { NORO_TRIAL } from "@/lib/noro-data/commercial-catalog";
import exampleProfileJson from "@/lib/noro-data/verify/example-profile.json";
import type { VerifiedProfile } from "@/lib/noro-data/verify/types";
import { ProductShowcase } from "./_landing/product-showcase";
import { LiveMetrics } from "./_landing/live-metrics";
import { HeroCommand } from "./_landing/hero-command";

const example = exampleProfileJson as VerifiedProfile;

const STATUSES: Array<{ status: string; meaning: string }> = [
  { status: "OFFICIAL_SOURCE", meaning: "Read directly from an official registry record." },
  { status: "CROSS_VERIFIED", meaning: "Two independent sources agree on the value." },
  { status: "SINGLE_SOURCE", meaning: "One source reports it; not yet cross-proven." },
  { status: "CONFLICTING", meaning: "Sources disagree. Both values are shown." },
  { status: "REPORTED_NOT_PROVEN", meaning: "Absent from the source. Absence is not proof." },
  { status: "AMBIGUOUS", meaning: "Several entities match. You choose; we never merge." },
  { status: "NOT_FOUND", meaning: "Searched and not found. Empty stays empty." },
];

const USE_CASES = [
  { product: "leads" as const, who: "Sales, growth & agencies", job: "Turn an ideal customer profile into a qualified account list, with a reason attached to every row." },
  { product: "commerce" as const, who: "Brands & e-commerce operators", job: "Watch competitor catalogs and prices, and see when something actually changed, with evidence." },
  { product: "verify" as const, who: "Compliance, diligence & KYB-adjacent teams", job: "Confirm a counterparty’s legal identity against official registries before you sign." },
  { product: "intelligence" as const, who: "Investors, analysts & strategy", job: "Research companies and follow their signals without losing track of where each claim came from." },
];

const PLANS = [
  { key: "leads" as const, price: LAUNCH_OFFERS.leads.monthlyUsd, allowance: `${LAUNCH_OFFERS.leads.limit} qualified companies / month`, trial: `${LAUNCH_OFFERS.leads.free} qualified companies during trial`, href: "/data/billing?product=leads#leads" },
  { key: "commerce" as const, price: null, allowance: "Store monitoring, product database & signals", trial: "Available with a N0RO account", href: "/commerce" },
  { key: "verify" as const, price: LAUNCH_OFFERS.verify.monthlyUsd, allowance: `${LAUNCH_OFFERS.verify.limit} registry checks / month`, trial: `${LAUNCH_OFFERS.verify.free} checks during trial`, href: "/data/billing?product=verify#verify" },
  { key: "intelligence" as const, price: LAUNCH_OFFERS.intelligence.monthlyUsd, allowance: `${LAUNCH_OFFERS.intelligence.limit} research asks / month`, trial: `${LAUNCH_OFFERS.intelligence.free} asks during trial`, href: "/data/billing?product=intelligence#intelligence" },
];

export default function MarketingPage() {
  const lei = example.fields.lei;
  return (
    <div className="n-app min-h-dvh overflow-x-clip bg-[var(--ink-0)]">
      <SiteHeader />
      <main>
        {/* ---------------- HERO ---------------- */}
        <section className="relative -mt-16 overflow-hidden pt-16">
          <div className="n-grid-bg pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_75%_65%_at_65%_40%,#000_10%,transparent_75%)]" aria-hidden />
          <div className="n-container relative grid items-center gap-10 pb-20 pt-14 lg:min-h-[min(860px,calc(100dvh-4rem))] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pb-24 lg:pt-8">
            <div className="n-rise relative z-10">
              <Link href="/verify" className="group inline-flex items-center gap-2 rounded-full border border-[var(--line-2)] bg-white/[0.03] py-1 pl-1 pr-3 text-[13px] text-[var(--fg-2)] hover:border-[var(--line-3)]">
                <span className="rounded-full bg-[#2BD982]/15 px-2 py-0.5 font-mono text-[12px] font-medium uppercase tracking-[0.08em] text-[#2BD982]">Verify</span>
                Check any legal entity against GLEIF
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <h1 className="n-display mt-7">
                Company data
                <br />
                you can <span className="n-serif pr-2 text-[1.08em]">prove.</span>
              </h1>
              <p className="n-lede mt-6 max-w-[34rem]">
                N0RO turns official registries and public sources into four focused workspaces — for prospecting, e-commerce, verification and research — with the source, date and status attached to every fact.
              </p>
              <div className="mt-8">
                <HeroCommand />
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a href="#pricing" className="n-btn n-btn--primary n-btn--lg">
                  Start free trial <ArrowRight className="h-4 w-4" />
                </a>
                <a href="#products" className="n-btn n-btn--ghost n-btn--lg">
                  Explore the products
                </a>
              </div>
              <p className="n-mono mt-4 text-[12px] text-[var(--fg-4)]">{NORO_TRIAL.disclosure}</p>
            </div>
            <div className="relative mx-auto w-full max-w-[560px] lg:max-w-none">
              <LogoStage3D />
            </div>
          </div>

          {/* Source strip */}
          <div className="relative border-t border-[var(--line-1)]">
            <div className="n-container flex flex-wrap items-center gap-x-10 gap-y-4 py-7">
              <p className="n-eyebrow">Built on primary sources</p>
              <div className="flex flex-wrap items-center gap-x-9 gap-y-3 text-[16px] font-semibold tracking-[-0.01em] text-[var(--fg-3)]">
                <span>GLEIF</span>
                <span>SEC EDGAR</span>
                <span>Public Shopify catalogs</span>
                <span>Owned company graph</span>
              </div>
              <Link href="/data/sources" className="n-link ml-auto inline-flex items-center gap-1 text-[13px]">
                Source registry <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* ---------------- PRODUCTS ---------------- */}
        <section id="products" className="scroll-mt-20 py-24 sm:py-32">
          <div className="n-container">
            <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end">
              <div>
                <p className="n-eyebrow">The platform</p>
                <h2 className="n-h1 mt-4">
                  Four products.
                  <br />
                  <span className="text-[var(--fg-3)]">One evidence graph.</span>
                </h2>
              </div>
              <p className="n-lede max-w-xl lg:justify-self-end">
                Each workspace is built for one job and shares the same canonical companies, sources and account. Move from a lead to a verified entity to a research question without re-keying anything.
              </p>
            </div>
            <div className="mt-14">
              <ProductShowcase />
            </div>
          </div>
        </section>

        {/* ---------------- EVIDENCE ---------------- */}
        <section id="evidence" className="relative scroll-mt-20 overflow-hidden border-t border-[var(--line-1)] bg-[var(--ink-1)] py-24 sm:py-32">
          <div className="n-dots-bg pointer-events-none absolute inset-0 opacity-40 [mask-image:linear-gradient(to_bottom,#000,transparent_70%)]" aria-hidden />
          <div className="n-container relative">
            <div className="max-w-2xl">
              <p className="n-eyebrow">The method</p>
              <h2 className="n-h1 mt-4">
                Every fact ships with its <span className="n-serif text-[1.06em]">receipt.</span>
              </h2>
              <p className="n-lede mt-5">
                A value on its own is a claim. In N0RO, every field carries a status, the source it came from, a link back to the record and the moment it was retrieved.
              </p>
            </div>

            {/* Anatomy of a field */}
            <div className="mt-14 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
              <div className="n-frame p-6 sm:p-8">
                <p className="n-mono text-[12px] uppercase tracking-[0.12em] text-[var(--fg-3)]">Anatomy of a verified field · {example.query}</p>
                <div className="mt-6 rounded-xl border border-[var(--line-2)] bg-[var(--ink-0)] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="n-mono text-[12px] uppercase tracking-[0.1em] text-[var(--fg-3)]">Legal Entity Identifier</p>
                      <p className="n-mono mt-2 whitespace-nowrap text-[16px] tracking-[-0.02em] text-[var(--fg-1)] sm:text-[24px]">{lei.value}</p>
                    </div>
                    <StatusBadge status={lei.status} />
                  </div>
                  <div className="mt-6 grid gap-4 border-t border-[var(--line-1)] pt-5 sm:grid-cols-3">
                    <div>
                      <p className="n-mono text-[12px] uppercase tracking-[0.1em] text-[var(--fg-4)]">Source</p>
                      <p className="mt-1 text-[14px] text-[var(--fg-1)]">{lei.source}</p>
                    </div>
                    <div>
                      <p className="n-mono text-[12px] uppercase tracking-[0.1em] text-[var(--fg-4)]">Retrieved</p>
                      <p className="n-mono mt-1 text-[13px] text-[var(--fg-1)]">{lei.retrievedAt.slice(0, 16).replace("T", " ")} UTC</p>
                    </div>
                    <div>
                      <p className="n-mono text-[12px] uppercase tracking-[0.1em] text-[var(--fg-4)]">Record</p>
                      {lei.sourceUrl ? (
                        <a href={lei.sourceUrl} target="_blank" rel="noopener noreferrer" className="n-link mt-1 inline-flex items-center gap-1 text-[14px]">
                          Open at source <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[var(--line-1)] p-4">
                    <p className="text-[13px] text-[var(--fg-3)]">Parent LEI</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="text-[14px] text-[var(--fg-4)]">Not reported</span>
                      <StatusBadge status={example.fields.parentLei.status} />
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line-1)] p-4">
                    <p className="text-[13px] text-[var(--fg-3)]">SEC CIK</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="n-mono text-[14px]">{example.fields.secCik.value}</span>
                      <StatusBadge status={example.fields.secCik.status} />
                    </div>
                  </div>
                </div>
                <p className="n-mono mt-5 text-[12px] text-[var(--fg-4)]">Real GLEIF / SEC EDGAR snapshot, dated. Not live monitoring.</p>
              </div>

              <div className="n-card p-6 sm:p-7">
                <p className="text-[14px] font-semibold">Seven statuses. No grey areas hidden.</p>
                <ul className="mt-5 space-y-3.5">
                  {STATUSES.map((s) => (
                    <li key={s.status} className="grid gap-1.5 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-start sm:gap-4">
                      <StatusBadge status={s.status} className="justify-self-start" />
                      <span className="text-[13px] leading-snug text-[var(--fg-2)]">{s.meaning}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <ol className="mt-16 grid gap-10 md:grid-cols-3 md:gap-8">
              {[
                { title: "Empty stays empty", body: "When the graph has no match, you see “no match” — never invented rows, contacts or metrics." },
                { title: "AI is labelled and grounded", body: "AI analysis is optional, marked as such, and must cite stored evidence IDs or it is discarded." },
                { title: "You decide on merges", body: "When legal names collide, N0RO shows the candidates and lets you pick. Nothing is silently merged." },
              ].map((p, i) => (
                <li key={p.title} className="border-t border-[var(--line-2)] pt-5">
                  <p className="n-mono text-[12px] tabular-nums text-[var(--fg-3)]">0{i + 1}</p>
                  <p className="mt-3 text-[16px] font-semibold">{p.title}</p>
                  <p className="mt-2 max-w-[44ch] text-[14px] leading-relaxed text-[var(--fg-2)]">{p.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <LiveMetrics />

        {/* ---------------- USE CASES ---------------- */}
        <section className="py-24 sm:py-32">
          <div className="n-container">
            <p className="n-eyebrow">Who it’s for</p>
            <h2 className="n-h1 mt-4 max-w-3xl">Built for teams who have to be right about a company.</h2>
            <ul className="mt-14 border-t border-[var(--line-2)]">
              {USE_CASES.map((u) => {
                const p = PRODUCT_NAV.find((x) => x.key === u.product)!;
                return (
                  <li key={u.who} className="border-b border-[var(--line-1)]">
                    <Link href={p.href} className="group grid gap-2 py-6 transition-colors hover:bg-white/[0.02] md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_160px] md:items-baseline md:gap-8 md:px-2">
                      <p className="text-[16px] font-semibold">{u.who}</p>
                      <p className="max-w-[60ch] text-[14px] leading-relaxed text-[var(--fg-2)]">{u.job}</p>
                      <p className="inline-flex items-center gap-2 text-[14px] font-medium md:justify-self-end">
                        <span className="h-1.5 w-1.5 rounded-[2px]" style={{ background: p.accent }} aria-hidden />
                        {p.label} <ArrowRight className="h-3.5 w-3.5 text-[var(--fg-3)] transition-transform group-hover:translate-x-0.5" />
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ---------------- DEVELOPERS ---------------- */}
        <section className="border-t border-[var(--line-1)] bg-[var(--ink-1)] py-24 sm:py-28">
          <div className="n-container grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="n-eyebrow">For developers</p>
              <h2 className="n-h2 mt-4">The same graph, one API key away.</h2>
              <p className="n-lede mt-5">
                Every response carries source attribution, so your application can show its work too. Issue a key, test in the playground, and watch usage per call.
              </p>
              <ul className="mt-7 space-y-2.5">
                {["Company search, profiles and signals", "Secret keys shown once at creation", "Usage logged per request, nothing padded"].map((t) => (
                  <li key={t} className="flex gap-2.5 text-[14px] text-[var(--fg-2)]">
                    <Check className="mt-0.5 h-4 w-4 text-[#2E7FFF]" /> {t}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/data/api" className="n-btn n-btn--secondary">
                  API workspace <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/data/docs" className="n-btn n-btn--ghost">
                  Read the docs
                </Link>
              </div>
              <p className="n-mono mt-6 text-[12px] text-[var(--fg-4)]">API plan ${LAUNCH_OFFERS.api.monthlyUsd}/month · {LAUNCH_OFFERS.api.limit.toLocaleString("en-US")} requests · 2-day trial</p>
            </div>
            <div className="n-frame overflow-hidden">
              <div className="flex items-center gap-2 border-b border-[var(--line-1)] px-4 py-3">
                <span className="n-mono text-[12px] text-[var(--fg-3)]">POST /api/v1/noro-data/companies/search</span>
              </div>
              <pre className="n-code !rounded-none !border-0 !bg-transparent">
                <span className="k">curl</span> -sS https://n0ro.com/api/v1/noro-data/companies/search \{"\n"}
                {"  "}-H <span className="s">&quot;Authorization: Bearer noro_…&quot;</span> \{"\n"}
                {"  "}-H <span className="s">&quot;Content-Type: application/json&quot;</span> \{"\n"}
                {"  "}-d <span className="s">&apos;{`{"q":"Microsoft","storeOnly":true,"limit":5}`}&apos;</span>
                {"\n\n"}
                <span className="c"># Each result includes sources, confidence and</span>{"\n"}
                <span className="c"># observation dates from the stored graph.</span>
              </pre>
            </div>
          </div>
        </section>

        {/* ---------------- PRICING ---------------- */}
        <section id="pricing" className="scroll-mt-20 border-t border-[var(--line-1)] py-24 sm:py-32">
          <div className="n-container">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
              <div className="max-w-xl">
                <p className="n-eyebrow">Pricing</p>
                <h2 className="n-h1 mt-4 [text-wrap:balance]">Pay for the product you use.</h2>
                <p className="n-lede mt-5">Each product is its own monthly subscription in USD, with its own 2-day free trial. Start with one and add another later.</p>
              </div>
              {/* The trial terms, stated once, plainly. */}
              <div className="n-frame p-5 sm:p-6">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-[14px] sm:grid-cols-4">
                  <div><dt className="n-mono text-[12px] uppercase tracking-[0.06em] text-[var(--fg-3)]">Today</dt><dd className="mt-1 font-semibold tabular-nums">$0</dd></div>
                  <div><dt className="n-mono text-[12px] uppercase tracking-[0.06em] text-[var(--fg-3)]">Free trial</dt><dd className="mt-1 font-semibold">2 days</dd></div>
                  <div><dt className="n-mono text-[12px] uppercase tracking-[0.06em] text-[var(--fg-3)]">Card</dt><dd className="mt-1 font-semibold">Required</dd></div>
                  <div><dt className="n-mono text-[12px] uppercase tracking-[0.06em] text-[var(--fg-3)]">Then</dt><dd className="mt-1 font-semibold">Monthly price below</dd></div>
                </dl>
                <p className="mt-4 border-t border-[var(--line-1)] pt-4 text-[13px] leading-relaxed text-[var(--fg-2)]">
                  Billing starts automatically when the trial ends. Cancel in Manage billing before then and you are not charged.
                </p>
                <Link href="/auth?next=%2Fdata%2Fbilling" className="n-btn n-btn--primary mt-5 w-full sm:w-auto">
                  Create your account <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <ul className="mt-14 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {PLANS.map((plan) => {
                const p = PRODUCT_NAV.find((x) => x.key === plan.key)!;
                return (
                  <li key={plan.key} className="n-card flex flex-col p-6">
                    <div className="flex items-center gap-3">
                      <ProductIcon product={plan.key} />
                      <h3 className="text-[16px] font-semibold">{p.label}</h3>
                    </div>
                    <p className="mt-3 min-h-[40px] text-[13px] leading-snug text-[var(--fg-3)]">{p.description}</p>
                    <div className="mt-6 flex items-baseline gap-1.5">
                      {plan.price != null ? (
                        <>
                          <span className="text-[48px] font-semibold tabular-nums tracking-[-0.04em]">${plan.price}</span>
                          <span className="text-[13px] text-[var(--fg-3)]">/ month after trial</span>
                        </>
                      ) : (
                        <span className="text-[24px] font-semibold leading-[60px] tracking-[-0.02em]">Included</span>
                      )}
                    </div>
                    <ul className="mt-4 flex-1 space-y-2 border-t border-[var(--line-1)] pt-4 text-[13px] text-[var(--fg-2)]">
                      <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 flex-none text-[var(--fg-3)]" aria-hidden /> {plan.allowance}</li>
                      <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 flex-none text-[var(--fg-3)]" aria-hidden /> {plan.trial}</li>
                      <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 flex-none text-[var(--fg-3)]" aria-hidden /> Source &amp; date on every result</li>
                    </ul>
                    <Link href={plan.href} className="n-btn n-btn--secondary mt-6 w-full">
                      {plan.price != null ? `Start ${p.label} trial` : "Open Commerce"}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="mt-6 text-[13px] text-[var(--fg-3)]">
              Each product is billed separately after its own trial. Commerce is included with any N0RO account.{" "}
              <Link href="/data/billing" className="n-link">Manage billing</Link>
            </p>
          </div>
        </section>

        {/* ---------------- CTA ---------------- */}
        <section className="px-4 pb-24 sm:pb-32">
          <div className="n-frame relative mx-auto grid max-w-[1176px] items-center gap-8 overflow-hidden px-6 py-12 sm:px-12 sm:py-16 md:grid-cols-[1fr_auto]">
            <div className="flex items-start gap-6">
              <div className="hidden h-16 w-16 flex-none place-items-center overflow-hidden sm:grid">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/nor3.png" alt="" width={64} height={64} className="h-16 w-16 scale-[1.6] object-contain" />
              </div>
              <div>
                <h2 className="n-h2 max-w-xl">Stop guessing about companies.</h2>
                <p className="n-lede mt-3 max-w-xl">Start with one product. Every answer comes with the evidence to back it up.</p>
              </div>
            </div>
            <div>
              <div className="flex flex-wrap gap-3">
                <a href="#pricing" className="n-btn n-btn--light n-btn--lg">Start free trial</a>
                <Link href="/verify" className="n-btn n-btn--secondary n-btn--lg">
                  <ScanSearch className="h-4 w-4" /> Verify a company
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
