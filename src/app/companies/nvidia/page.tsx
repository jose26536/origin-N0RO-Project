import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import profile from "@/lib/noro-data/verify/example-profile.json";
import { SiteHeader } from "@/components/n0ro/SiteHeader";
import { SiteFooter } from "@/components/n0ro/SiteFooter";
import { StatusBadge } from "@/components/n0ro/brand";

export const metadata = { title: "NVIDIA Corporation — company identity evidence | N0RO", description: "NVIDIA legal identity snapshot from GLEIF with retrieval date and source links. Inspect evidence and limitations, then run a fresh check.", alternates: { canonical: "https://n0ro.com/companies/nvidia" } };

const FIELDS = [
  ["legalName", "Legal name"],
  ["lei", "LEI"],
  ["entityStatus", "Entity status"],
  ["registrationStatus", "Registration status"],
  ["jurisdiction", "Jurisdiction"],
] as const;

export default function CompanyExample() {
  return (
    <div className="min-h-dvh bg-[var(--ink-1)]">
      <SiteHeader />
      <main className="n-container py-12 sm:py-20">
        <Link href="/companies" className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--fg-3)] hover:text-[var(--fg-1)]"><ArrowLeft className="h-3.5 w-3.5" /> Company examples</Link>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-6">
          <div>
            <StatusBadge status={profile.verificationStatus} />
            <h1 className="n-h1 mt-4">NVIDIA Corporation</h1>
            <p className="n-body mt-3 max-w-2xl">Official-registry identity example. Retrieved <span className="n-mono text-[var(--fg-1)]">{profile.retrievedAt.slice(0, 16).replace("T", " ")} UTC</span>. This snapshot is not a current financial or risk assessment.</p>
          </div>
          <Link href="/verify?company=NVIDIA%20Corporation" className="n-btn n-btn--primary">Run a fresh check</Link>
        </div>
        <div className="n-table-wrap mt-10">
          <table className="n-table min-w-[680px]">
            <thead><tr><th>Field</th><th>Value</th><th>Status</th><th>Source</th><th>Retrieved</th></tr></thead>
            <tbody>
              {FIELDS.map(([key, label]) => {
                const f = profile.fields[key];
                return (
                  <tr key={key}>
                    <td className="n-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--fg-3)]">{label}</td>
                    <td className="n-cell-strong">{f.value ?? "Unknown"}</td>
                    <td><StatusBadge status={f.status} /></td>
                    <td><a href={f.sourceUrl ?? undefined} rel="noopener noreferrer" target="_blank" className="n-source hover:text-[var(--fg-1)]"><span className="n-source__name">{f.source}</span> <ArrowUpRight className="h-3 w-3" /></a></td>
                    <td className="n-mono text-[11px] text-[var(--fg-3)]">{f.retrievedAt.slice(0, 16).replace("T", " ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="n-notice n-notice--warn mt-6">Confidence is represented by each field’s verification status. Official-source identity does not establish creditworthiness or buying intent. Parent relationships and cross-source matches require separate evidence.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
