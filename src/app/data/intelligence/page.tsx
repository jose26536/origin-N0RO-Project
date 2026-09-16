import { ProductApp } from "@/components/noro-data/ProductApp";
import { consoleSnapshot, readAccountId } from "@/lib/noro-data/console-session";
import { Suspense } from "react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "NORO Intelligence",
  description: "Track change. Find momentum.",
};

async function IntelligenceWorkspace() {
  const id = await readAccountId();
  const snap = id ? await consoleSnapshot(id) : null;
  return <ProductApp product="intelligence" initial={snap} />;
}

export default function IntelligencePage() {
  return (
    <Suspense fallback={<div className="px-6 py-16 text-[13px] text-[var(--noro-text-muted)]">Loading NORO Intelligence…</div>}>
      <IntelligenceWorkspace />
    </Suspense>
  );
}
