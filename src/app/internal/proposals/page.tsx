import { getProposal, listPendingProposals } from "@/lib/actions/proposal";
import { InternalProposalsApp } from "@/components/proposal/InternalProposalsApp";

export const dynamic = "force-dynamic";

export default async function InternalProposalsPage() {
  let items;
  let initialProposal;
  try {
    items = await listPendingProposals();
    initialProposal = items[0]
      ? await getProposal(items[0].id).catch(() => null)
      : null;
  } catch {
    return (
      <main className="grid min-h-dvh place-items-center bg-[var(--ink-1)] px-6">
        <div className="n-card p-6 text-center"><p className="n-status n-status--conflict">DENIED</p><p className="mt-3 text-[13px] text-[var(--fg-3)]">This area is limited to internal operators.</p></div>
      </main>
    );
  }

  return (
    <InternalProposalsApp
      initialItems={items}
      initialProposal={initialProposal}
    />
  );
}
