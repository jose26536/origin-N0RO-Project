import Link from 'next/link';
import { ArrowRight, Ban, History, Package, Radar, Store } from 'lucide-react';
import { PageHeader } from '@/components/n0ro/brand';
import { OperatingBrief } from './OperatingBrief';
import { CommerceOverview } from './CommerceOverview';

const MODULES = [
  { icon: Store, title: 'Store intelligence', text: 'Registered Shopify stores, scheduled observations and visible freshness for each one.', href: '/commerce/stores', cta: 'Open stores' },
  { icon: Package, title: 'Product database', text: 'Observed products, variants, prices and collections across monitored stores, with filters.', href: '/commerce/products', cta: 'Search products' },
  { icon: History, title: 'Price history', text: 'Every product keeps its stored observations, charted as a step line with no interpolation.', href: '/commerce/products', cta: 'Pick a product' },
  { icon: Radar, title: 'Signals', text: 'Catalog, pricing, discount and technology activity — each with why-now facts and source lineage.', href: '/commerce/signals', cta: 'Review signals' },
];

export function CommerceHome() {
  return (
    <main className="mx-auto w-full max-w-[1320px] space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        product="commerce"
        eyebrow="E-commerce · Store & product intelligence"
        title="Monitor stores. Keep the history. Cite the source."
        description="Observe public Shopify catalogs, keep product and price history, and see deterministic changes. Every observation links back to its source. Included with a N0RO account."
        actions={<Link href="/commerce/stores" className="n-btn n-btn--primary n-btn--sm">Open stores <ArrowRight className="h-3.5 w-3.5" /></Link>}
      />
      <OperatingBrief product="commerce" />
      <CommerceOverview />
      <section>
        <p className="n-eyebrow">Modules</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {MODULES.map(m => (
            <Link key={m.title} href={m.href} className="n-card n-card--interactive group flex flex-col p-5">
              <span className="n-product-icon" style={{ ['--accent' as string]: '#C77DFF' }}><m.icon strokeWidth={1.8} /></span>
              <h2 className="mt-4 text-[15px] font-semibold">{m.title}</h2>
              <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-[var(--fg-3)]">{m.text}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-medium text-[#C77DFF]">{m.cta} <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
      </section>
      <section className="flex flex-wrap items-start gap-4 rounded-2xl border border-[var(--line-1)] bg-[var(--ink-2)] p-5">
        <Ban className="mt-0.5 h-4 w-4 flex-none text-[var(--fg-3)]" />
        <div>
          <p className="text-[13.5px] font-semibold">What N0RO does not estimate</p>
          <p className="mt-1 text-[13px] text-[var(--fg-3)]">Sales, traffic, revenue, demand and buying intent are not estimated. Missing observations stay missing — gaps are shown, not filled.</p>
        </div>
      </section>
    </main>
  );
}
