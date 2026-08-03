import { getProposal, listPendingProposals } from "@/lib/actions/proposal";
import { InternalProposalsApp } from "@/components/proposal/InternalProposalsApp";

export const dynamic = "force-dynamic";

export default async function InternalProposalsPage() {
  const items = await listPendingProposals();
  const initialProposal = items[0]
    ? await getProposal(items[0].id).catch(() => null)
    : null;

  return (
    <InternalProposalsApp
      initialItems={items}
      initialProposal={initialProposal}
    />
  );
}
