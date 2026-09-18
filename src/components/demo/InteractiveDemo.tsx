"use client";

import { useState } from "react";
import Link from "next/link";
import {
  DEMO_API_EXAMPLE,
  DEMO_COMPANIES,
  DEMO_INBOX,
  DEMO_LABEL,
  DEMO_QUERY,
  DEMO_SEQUENCE,
  type DemoCompany,
} from "@/lib/noro-data/demo-story";
import { NdButton } from "@/components/noro-data/ui";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";

const STEPS = [
  "Ask",
  "Results",
  "Company",
  "People",
  "List",
  "Campaign",
  "Sequence",
  "Inbox",
  "API",
] as const;

export function InteractiveDemo() {
  const [step, setStep] = useState(0);
  const [company, setCompany] = useState<DemoCompany>(DEMO_COMPANIES[0]!);
  const [saved, setSaved] = useState(false);

  return (
    <div className="min-h-dvh bg-[#05060a] text-white">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2">
          <NoroWordmark size={28} />
          <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200">
            {DEMO_LABEL}
          </span>
        </Link>
        <Link href="/data" className="text-[13px] text-[#c4b5fd]">
          Start free
        </Link>
      </header>
      <main className="mx-auto grid max-w-[1180px] gap-6 px-4 py-8 lg:grid-cols-[220px_1fr] sm:px-8">
        <ol className="space-y-1 text-[13px]">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => setStep(i)}
                className={`w-full rounded-lg px-3 py-2 text-left ${i === step ? "bg-white/10 text-white" : "text-[#9b98a8]"}`}
              >
                {i + 1}. {label}
              </button>
            </li>
          ))}
        </ol>
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0d14] shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 text-[12px] text-[#6b7280]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#fb7185]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]" />
            <span className="ml-3 font-mono">noro.demo / {STEPS[step]}</span>
            <span className="ml-auto text-amber-200">{DEMO_LABEL} content — not production metrics</span>
          </div>
          <div className="p-5 sm:p-8">
            {step === 0 ? (
              <div>
                <p className="noro-ai-chip">NORO AI · DEMO</p>
                <h1 className="mt-4 text-[1.8rem] font-black">Ask across API, Leads and Intelligence</h1>
                <p className="mt-4 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-[15px]">{DEMO_QUERY}</p>
                <NdButton className="mt-4" onClick={() => setStep(1)}>
                  Run DEMO question
                </NdButton>
              </div>
            ) : null}
            {step === 1 ? (
              <div className="space-y-3">
                <p className="text-[13px] text-[#9b98a8]">Structured DEMO companies. Not the live 10k corpus.</p>
                {DEMO_COMPANIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="w-full rounded-xl border border-white/10 px-4 py-3 text-left"
                    onClick={() => {
                      setCompany(c);
                      setStep(2);
                    }}
                  >
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-[12px] text-[#9b98a8]">
                      {c.city} · {c.industry} · {DEMO_LABEL}
                    </p>
                  </button>
                ))}
              </div>
            ) : null}
            {step === 2 ? (
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-amber-200">{DEMO_LABEL} company</p>
                <h2 className="mt-2 text-[1.6rem] font-bold">{company.name}</h2>
                <p className="mt-2 text-[14px] text-[#9b98a8]">{company.summary}</p>
                <p className="mt-4 text-[13px] text-[#c4c2d0]">Sources: {company.sources.join(", ")}</p>
                <ul className="mt-3 space-y-1 text-[13px] text-[#c4c2d0]">
                  {company.timeline.map((t) => (
                    <li key={t.at}>
                      {t.at} · {t.title} — {t.detail}
                    </li>
                  ))}
                </ul>
                <NdButton className="mt-5" onClick={() => setStep(3)}>
                  Find decision makers
                </NdButton>
              </div>
            ) : null}
            {step === 3 ? (
              <div>
                <p className="text-[13px] text-[#9b98a8]">DEMO people. verified: false. No emails invented.</p>
                <ul className="mt-3 space-y-2">
                  {company.people.map((p) => (
                    <li key={p.name} className="rounded-lg border border-white/10 px-3 py-2 text-[14px]">
                      {p.name} · {p.role} · not verified
                    </li>
                  ))}
                </ul>
                <NdButton className="mt-4" onClick={() => setStep(4)}>
                  Continue
                </NdButton>
              </div>
            ) : null}
            {step === 4 ? (
              <div>
                <p className="text-[15px] text-white">Save {company.name} to DEMO list “London cyber ICP”.</p>
                <NdButton
                  className="mt-4"
                  onClick={() => {
                    setSaved(true);
                    setStep(5);
                  }}
                >
                  Save to list
                </NdButton>
              </div>
            ) : null}
            {step === 5 ? (
              <div>
                <p className="text-[15px]">List saved: {saved ? "London cyber ICP (DEMO)" : "not saved"}</p>
                <NdButton className="mt-4" onClick={() => setStep(6)}>
                  Create campaign
                </NdButton>
              </div>
            ) : null}
            {step === 6 ? (
              <div>
                <h2 className="text-[1.3rem] font-bold">{DEMO_SEQUENCE.name}</h2>
                <ol className="mt-4 space-y-3">
                  {DEMO_SEQUENCE.steps.map((s, i) => (
                    <li key={i} className="rounded-xl border border-white/10 p-3 text-[13px]">
                      {s.type === "wait" ? `Wait ${s.waitHours}h` : s.subject}
                      {s.body ? <p className="mt-2 text-[#9b98a8]">{s.body}</p> : null}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-[12px] text-[#6b7280]">DEMO copy. No mailbox is connected. Nothing is sent.</p>
                <NdButton className="mt-4" onClick={() => setStep(7)}>
                  Open inbox
                </NdButton>
              </div>
            ) : null}
            {step === 7 ? (
              <div>
                {DEMO_INBOX.map((t) => (
                  <div key={t.id} className="rounded-xl border border-white/10 p-4">
                    <p className="text-[12px] text-amber-200">{DEMO_LABEL} thread</p>
                    <p className="mt-1 font-semibold">{t.subject}</p>
                    <p className="mt-2 text-[13px] text-[#9b98a8]">{t.preview}</p>
                  </div>
                ))}
                <NdButton className="mt-4" onClick={() => setStep(8)}>
                  Same company via NORO API
                </NdButton>
              </div>
            ) : null}
            {step === 8 ? (
              <div>
                <p className="font-mono text-[12px] text-[#9b98a8]">
                  {DEMO_API_EXAMPLE.method} {DEMO_API_EXAMPLE.path}
                </p>
                <pre className="mt-3 overflow-auto rounded-xl bg-black/40 p-4 text-[12px] text-[#c4c2d0]">
                  {JSON.stringify(DEMO_API_EXAMPLE.request, null, 2)}
                </pre>
                <pre className="mt-3 overflow-auto rounded-xl bg-black/40 p-4 text-[12px] text-[#c4c2d0]">
                  {JSON.stringify(DEMO_API_EXAMPLE.response, null, 2)}
                </pre>
                <Link href="/data/api" className="mt-4 inline-block text-[13px] text-[#c4b5fd]">
                  Start with a real API key →
                </Link>
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
