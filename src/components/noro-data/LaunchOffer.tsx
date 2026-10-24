import Link from "next/link";
import { LAUNCH_OFFERS } from "@/lib/noro-data/launch-offers";
export function LaunchOffer({ product }: { product: keyof typeof LAUNCH_OFFERS }) {
  const p = LAUNCH_OFFERS[product];
  return <section className="mx-auto max-w-5xl px-5 py-10">
    <p className="text-sm font-semibold uppercase tracking-widest text-violet-300">{p.name}</p>
    <h1 className="mt-3 max-w-3xl text-3xl font-semibold leading-tight text-white sm:text-5xl">{p.promise}</h1>
    <p className="mt-5 text-stone-300">$0 today · 2-day free trial · Card required · {p.free} {p.unit} during trial.</p>
    <p className="mt-2 text-sm text-stone-400">Then ${p.monthlyUsd} every month automatically for {p.limit.toLocaleString()} {p.unit} per billing month. Cancel before trial end to avoid the first charge.</p>
    <div className="mt-5 flex flex-wrap gap-4 text-sm"><a href={`/data/billing?product=${product}#${product}`} className="rounded-lg bg-violet-500 px-5 py-3 font-semibold text-white">Start free trial — $0 today</a>{product === "api" ? <Link href="/data/docs" className="px-3 py-3 text-violet-200">Read the quickstart →</Link> : <Link href="/verify" className="px-3 py-3 text-violet-200">Try a company check →</Link>}</div>
    <p className="mt-5 max-w-3xl text-sm text-stone-400">{product === "leads" ? "Describe an industry, geography and company criteria. Results explain the match, sources, confidence and last checked date. Company qualification only; contacts and outreach are not included." : product === "intelligence" ? "Ask about companies in our stored data. Review the answer, supporting records and gaps before making a decision. Coverage and freshness vary by source." : "Create an account, issue a key, then make your first company search. Each result carries the evidence available in NORO; missing facts remain unknown."}</p>
  </section>;
}
export function LaunchPricing() {
 return <section id="pricing" className="mx-auto max-w-6xl px-5 py-14"><h2 className="text-3xl font-semibold text-white">Choose your 2-day free trial.</h2><p className="mt-3 text-stone-400">Card required. $0 today, then automatic monthly billing at the price shown. Cancel in Manage billing before the trial ends to avoid the first charge.</p><div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(LAUNCH_OFFERS).map(([id,p])=><article key={id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6"><h3 className="font-semibold text-violet-200">{p.name}</h3><p className="mt-4 text-3xl text-white">${p.monthlyUsd}<span className="text-sm text-stone-400">/month</span></p><p className="mt-3 text-sm text-stone-300">{p.limit.toLocaleString()} {p.unit}/month</p><p className="mt-2 text-sm text-stone-400">{p.free} {p.unit} during the 2-day trial. $0 today; then ${p.monthlyUsd} every month.</p><Link href={`/data/billing?product=${id}#${id}`} className="mt-6 inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">Start free trial</Link></article>)}</div></section>;
}
