import { renderToBuffer } from "@react-pdf/renderer";
import { getProposalByToken, getProposalSnapshot } from "./service";
import { ProposalPdfDocument } from "./pdf";

export async function renderProposalPdfByToken(token: string) {
  const proposal = await getProposalByToken(token);
  const buffer = await renderToBuffer(
    <ProposalPdfDocument proposal={proposal} />,
  );
  return { proposal, buffer };
}

export async function renderProposalPdfById(proposalId: string) {
  const proposal = await getProposalSnapshot(proposalId);
  const buffer = await renderToBuffer(
    <ProposalPdfDocument proposal={proposal} />,
  );
  return { proposal, buffer };
}
