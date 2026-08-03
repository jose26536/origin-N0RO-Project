import { Resend } from "resend";

type SendProposalEmailInput = {
  to: string;
  startupName: string;
  proposalUrl: string;
  proposalTitle: string;
};

export async function sendProposalReadyEmail(
  input: SendProposalEmailInput,
): Promise<{ ok: boolean; mode: "resend" | "log"; id?: string }> {
  const subject = "Your N0RO Proposal is Ready";
  const html = `
    <div style="font-family: Georgia, serif; background:#070707; color:#f5f5f4; padding:48px 24px;">
      <div style="max-width:560px;margin:0 auto;">
        <p style="letter-spacing:0.12em;text-transform:uppercase;color:#a8a29e;font-size:12px;">N0RO</p>
        <h1 style="font-weight:400;font-size:32px;line-height:1.15;margin:24px 0 16px;">Your proposal is ready</h1>
        <p style="color:#d6d3d1;font-size:16px;line-height:1.6;">
          We’ve prepared a fixed-price software proposal for <strong>${input.startupName}</strong>.
        </p>
        <p style="margin:32px 0;">
          <a href="${input.proposalUrl}" style="display:inline-block;background:#f5f5f4;color:#0c0a09;text-decoration:none;padding:14px 22px;border-radius:999px;font-family:Helvetica,Arial,sans-serif;font-size:14px;">
            View proposal
          </a>
        </p>
        <p style="color:#78716c;font-size:13px;line-height:1.5;">${input.proposalTitle}</p>
      </div>
    </div>
  `;

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.PROPOSAL_FROM_EMAIL?.trim() || "N0RO <proposals@n0ro.dev>";

  if (!apiKey) {
    console.info("[proposal:email]", {
      to: input.to,
      subject,
      proposalUrl: input.proposalUrl,
    });
    return { ok: true, mode: "log" };
  }

  const resend = new Resend(apiKey);
  const result = await resend.emails.send({
    from,
    to: input.to,
    subject,
    html,
  });

  if (result.error) {
    throw new Error(result.error.message);
  }

  return { ok: true, mode: "resend", id: result.data?.id };
}
