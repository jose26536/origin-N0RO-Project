import { NextRequest, NextResponse } from "next/server";
import { renderProposalPdfByToken } from "@/lib/proposal/render-pdf";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const { proposal, buffer } = await renderProposalPdfByToken(token);
    const filename = `${proposal.startupName.replace(/\s+/g, "-")}-N0RO-Proposal-V${proposal.currentVersion}.pdf`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate PDF";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
