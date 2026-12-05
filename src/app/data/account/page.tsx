"use client";

import Link from "next/link";
import { CodeXml, CreditCard, Gauge, LogOut } from "lucide-react";
import { AuthGate } from "@/components/noro-data/AuthGate";
import { useNoroSession } from "@/components/noro-data/session";

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-[880px] px-4 py-6 sm:px-8 sm:py-8">
      <div className="n-page-head">
        <p className="n-eyebrow">Platform · Account</p>
        <h1 className="n-page-title mt-2">Account</h1>
      </div>
      <AuthGate>
        <AccountInner />
      </AuthGate>
    </main>
  );
}

function AccountInner() {
  const { snap, signOut } = useNoroSession();
  const email = snap?.account.email ?? "";
  return (
    <div className="mt-6 space-y-5">
      <section className="n-card n-card--raised flex flex-wrap items-center gap-4 p-6">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-[#7C5CFF] to-[#2E7FFF] text-[18px] font-semibold uppercase text-white">{email.slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold">{email}</p>
          <p className="text-[13px] text-[var(--fg-3)]">{snap?.account.planLabel ?? snap?.account.plan}</p>
        </div>
        <button type="button" className="n-btn n-btn--secondary n-btn--sm" onClick={() => void signOut()}>
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </section>
      <section className="n-panel">
        <div className="n-panel__head"><p className="n-panel__title">Session</p></div>
        <p className="p-5 text-[13px] leading-relaxed text-[var(--fg-2)]">
          Session cookie <code className="n-mono text-[12px] text-[var(--fg-1)]">noro_data_sid</code> is httpOnly, SameSite=Lax, path=/, 30 days.
          Refreshing API, Leads, Intelligence or the landing page does not require a new login.
        </p>
      </section>
      <section className="grid gap-3 sm:grid-cols-3">
        {[
          { href: "/data/billing", icon: CreditCard, t: "Billing", b: "Trials, plans and invoices" },
          { href: "/data/api?tab=usage", icon: Gauge, t: "Usage", b: "Metered requests and limits" },
          { href: "/data/api?tab=keys", icon: CodeXml, t: "API keys", b: "Issue and revoke keys" },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="n-card n-card--interactive p-5">
            <l.icon className="h-4 w-4 text-[var(--fg-2)]" strokeWidth={1.8} />
            <p className="mt-3 text-[14px] font-semibold">{l.t}</p>
            <p className="mt-0.5 text-[12.5px] text-[var(--fg-3)]">{l.b}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
