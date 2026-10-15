"use client";

import Link from "next/link";
import { productAiWorkflow } from "@/lib/noro-data/ai/product-workflows";
import type { NoroProductId } from "@/lib/noro-data/types";
import { useNoroSessionOptional } from "./session";
import { AiNativeBadge } from "./AiNativeBadge";

const PILLAR: Record<string, string> = {
  frigade: "Product workflow",
  audun: "Agent orchestration",
  bernard: "Evidence provenance",
};

export function AiNativeWorkflow({ product }: { product: NoroProductId | "verify" | "commerce" | "missions" }) {
  const session = useNoroSessionOptional();
  const workflow = productAiWorkflow(product, session?.snap ?? null);
  const done = workflow.steps.filter(s => s.done).length;

  return (
    <section className="mb-6 rounded-2xl border border-violet-400/20 bg-gradient-to-br from-[#14121f] via-[#0f1118] to-[#0b0d14] p-4 sm:p-5" aria-label="AI Native workflow">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <AiNativeBadge size="sm" />
            <span className="text-[11px] uppercase tracking-[0.14em] text-[#8b8a99]">{PILLAR[workflow.pillar]}</span>
          </div>
          <h2 className="mt-2 text-[17px] font-semibold text-white">{workflow.title}</h2>
          <p className="mt-1 text-[13px] text-[#9b98a8]">{workflow.promise}</p>
        </div>
        <div className="text-right">
          <p className="font-mono text-[12px] text-[#c4b5fd]">{done}/{workflow.steps.length}</p>
          <p className="text-[11px] text-[#6b7280]">{workflow.complete ? "Workflow complete" : "Activation progress"}</p>
        </div>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2">
        {workflow.steps.map((step, i) => (
          <li key={step.id} className={`rounded-xl border px-3 py-2.5 ${step.done ? "border-emerald-400/25 bg-emerald-400/[0.06]" : "border-white/10 bg-black/20"}`}>
            <p className="text-[12px] font-medium text-white">
              <span className="mr-2 font-mono text-[#8b8a99]">{i + 1}.</span>
              {step.title}
              <span className={`ml-2 text-[10px] uppercase tracking-wider ${step.done ? "text-emerald-300" : "text-amber-200/80"}`}>{step.done ? "Done" : "Open"}</span>
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#9b98a8]">{step.detail}</p>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link href={workflow.nextHref} className="inline-flex rounded-lg bg-violet-500/90 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-violet-400">
          {workflow.nextLabel}
        </Link>
        {session?.snap?.aiNative ? (
          <p className="text-[12px] text-[#6b7280]">
            AI analysis: {session.snap.aiNative.analysisEnabled ? `enabled · ${session.snap.aiNative.model}` : "not enabled in this environment"}
          </p>
        ) : null}
      </div>
    </section>
  );
}
