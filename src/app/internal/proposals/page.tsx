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
      <main className="flex min-h-dvh items-center justify-center bg-[#05060a] px-6">
        <p className="text-[14px] text-[#9b98a8]">DENIED</p>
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
