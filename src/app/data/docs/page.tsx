import Link from "next/link";
import { CAPABILITIES } from "@/lib/noro-data/catalog";

export const metadata = {
  title: "NORO Data docs",
  description: "Endpoint reference for the NORO Data sandbox gateway.",
};

export default function DataDocsIndex() {
  return (
    <div className="min-h-dvh bg-[#05060a] text-white">
      <div className="mx-auto max-w-3xl px-5 py-16">
        <p className="text-[11px] uppercase tracking-[0.18em] text-violet-300">
          Documentation · indexable endpoint pages
        </p>
        <h1 className="mt-2 font-display text-4xl">NORO Data API</h1>
        <p className="mt-3 text-[14px] text-[#9b98a8]">
          POST <code>/api/v1/noro-data/&lt;category&gt;/&lt;action&gt;</code> with{" "}
          <code>Authorization: Bearer nd_sandbox_…</code>. Upstream credentials never leave the
          gateway.
        </p>
        <ul className="mt-8 space-y-3">
          {CAPABILITIES.map((c) => (
            <li key={c.id}>
              <Link
                href={`/data/docs/${c.id}`}
                className="block rounded-2xl border border-white/[0.08] bg-[#0e1118] p-4 hover:border-violet-400/40"
              >
                <p className="font-mono text-sm text-violet-200">noro.data.{c.category}.{c.action}</p>
                <p className="mt-1 text-[13px] text-[#9b98a8]">{c.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-[13px] text-[#6b7280]">
          <Link href="/data">← NORO Data</Link>
        </p>
      </div>
    </div>
  );
}
