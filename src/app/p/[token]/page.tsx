import { notFound } from "next/navigation";
import { getPublicProposalForCustomer } from "@/lib/actions/proposal";
import { CustomerProposalPage } from "@/components/proposal/CustomerProposalPage";

export default async function PublicProposalRoute({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const proposal = await getPublicProposalForCustomer(token).catch(() => null);
  if (!proposal) notFound();
  return <CustomerProposalPage initial={proposal} />;
}
