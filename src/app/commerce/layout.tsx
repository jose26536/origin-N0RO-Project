import { Suspense } from 'react';
import Link from 'next/link';
import { ProductNavLinks } from '@/components/noro-data/ProductNavLinks';
export default function CommerceLayout({ children }: { children: React.ReactNode }) {
  return <div className="nd-root min-h-dvh bg-[#05060a] text-[#f8f9fb]"><header className="border-b border-white/10 px-5 py-5"><div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6"><Link href="/" className="text-xl font-semibold tracking-tight">N0ro</Link><Suspense><ProductNavLinks className="max-w-full flex-wrap" /></Suspense></div></header>{children}<footer className="mx-auto max-w-6xl border-t border-white/10 px-5 py-8 text-sm text-[#aaa6b8]">N0ro Commerce · Source-backed ecommerce observations</footer></div>;
}
