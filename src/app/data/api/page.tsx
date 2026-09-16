import { ProductApp } from "@/components/noro-data/ProductApp";
import { consoleSnapshot, readAccountId } from "@/lib/noro-data/console-session";
import { Suspense } from "react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "NORO API",
  description: "One key. Multiple data sources. Prepaid pay-as-you-go.",
};

async function ApiWorkspace() {
  const id = await readAccountId();
  const snap = id ? await consoleSnapshot(id) : null;
  return <ProductApp product="api" initial={snap} />;
}

export default function ApiPage() {
  return (
    <Suspense fallback={<div className="px-6 py-16 text-[13px] text-[var(--noro-text-muted)]">Loading NORO API…</div>}>
      <ApiWorkspace />
    </Suspense>
  );
}
