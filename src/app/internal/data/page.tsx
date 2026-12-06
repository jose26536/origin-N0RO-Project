import { requireInternalOperator } from "@/lib/auth/guards";
import { OperatorConsole } from "@/components/noro-data/OperatorConsole";
import { operatorPayload } from "@/lib/noro-data/operator";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "N0RO Data operator",
};

export default async function InternalDataPage() {
  try {
    await requireInternalOperator();
  } catch {
    return (
      <main className="grid min-h-dvh place-items-center bg-[var(--ink-1)] px-6">
        <div className="n-card p-6 text-center"><p className="n-status n-status--conflict">DENIED</p><p className="mt-3 text-[13px] text-[var(--fg-3)]">This area is limited to internal operators.</p></div>
      </main>
    );
  }
  return <OperatorConsole initial={await operatorPayload()} />;
}
