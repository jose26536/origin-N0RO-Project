/**
 * Cold-email sender abstraction for NORO Leads.
 * Credentials never leave the server. Missing config is not treated as a send.
 */
import { COLD_EMAIL_DISPATCH_FROZEN } from "./outreach/freeze";

export const SENDER_CONFIGURATION_REQUIRED = "SENDER_CONFIGURATION_REQUIRED" as const;

export type SenderProviderId =
  | "resend"
  | "smtp"
  | "ses"
  | "sendgrid"
  | "mailgun"
  | "postmark"
  | "gmail";

export type SenderConfig = {
  configured: boolean;
  provider: SenderProviderId | null;
  from: string | null;
  code: typeof SENDER_CONFIGURATION_REQUIRED | "ok";
  note: string;
};

export type SenderVerifyResult =
  | {
      ok: true;
      provider: SenderProviderId;
      from: string | null;
      code: "ok";
    }
  | {
      ok: false;
      provider: SenderProviderId | null;
      from: null;
      code: typeof SENDER_CONFIGURATION_REQUIRED;
      error: string;
    };

export type CampaignLifecycleStatus =
  | "DRAFT"
  | "READY"
  | "SCHEDULED"
  | "SENT"
  | "FAILED"
  | "REPLIED";

function present(value: string | undefined, min = 8): string | null {
  const key = value?.trim() ?? "";
  if (key.length < min) return null;
  if (/^your[_-]?api[_-]?key$/i.test(key)) return null;
  return key;
}

export function detectSenderConfig(env: NodeJS.ProcessEnv = process.env): SenderConfig {
  const resend = present(env.RESEND_API_KEY, 12);
  if (resend) {
    return {
      configured: true,
      provider: "resend",
      from: present(env.RESEND_FROM || env.EMAIL_FROM, 3),
      code: "ok",
      note: "Resend is configured server-side. Credentials are never sent to the browser.",
    };
  }

  const sendgrid = present(env.SENDGRID_API_KEY, 12);
  if (sendgrid) {
    return {
      configured: true,
      provider: "sendgrid",
      from: present(env.SENDGRID_FROM || env.EMAIL_FROM, 3),
      code: "ok",
      note: "SendGrid is configured server-side.",
    };
  }

  const mailgun = present(env.MAILGUN_API_KEY, 12);
  if (mailgun) {
    return {
      configured: true,
      provider: "mailgun",
      from: present(env.MAILGUN_FROM || env.EMAIL_FROM, 3),
      code: "ok",
      note: "Mailgun is configured server-side.",
    };
  }

  const postmark = present(env.POSTMARK_SERVER_TOKEN || env.POSTMARK_API_KEY, 12);
  if (postmark) {
    return {
      configured: true,
      provider: "postmark",
      from: present(env.POSTMARK_FROM || env.EMAIL_FROM, 3),
      code: "ok",
      note: "Postmark is configured server-side.",
    };
  }

  const sesKey = present(env.AWS_SES_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID, 12);
  const sesSecret = present(env.AWS_SES_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY, 12);
  if (sesKey && sesSecret && (env.AWS_SES_REGION || env.AWS_REGION)) {
    return {
      configured: true,
      provider: "ses",
      from: present(env.SES_FROM || env.EMAIL_FROM, 3),
      code: "ok",
      note: "AWS SES is configured server-side.",
    };
  }

  const smtpHost = present(env.SMTP_HOST, 3);
  const smtpUser = present(env.SMTP_USER || env.SMTP_USERNAME, 1);
  const smtpPass = present(env.SMTP_PASS || env.SMTP_PASSWORD, 4);
  if (smtpHost && smtpUser && smtpPass) {
    return {
      configured: true,
      provider: "smtp",
      from: present(env.SMTP_FROM || env.EMAIL_FROM, 3),
      code: "ok",
      note: "SMTP is configured server-side.",
    };
  }

  const gmailClient = present(env.GMAIL_CLIENT_ID, 8);
  const gmailSecret = present(env.GMAIL_CLIENT_SECRET, 8);
  const gmailRefresh = present(env.GMAIL_REFRESH_TOKEN, 8);
  if (gmailClient && gmailSecret && gmailRefresh) {
    return {
      configured: true,
      provider: "gmail",
      from: present(env.GMAIL_FROM || env.EMAIL_FROM, 3),
      code: "ok",
      note: "Gmail OAuth is configured server-side.",
    };
  }

  return {
    configured: false,
    provider: null,
    from: null,
    code: SENDER_CONFIGURATION_REQUIRED,
    note: "No sender provider is configured. Connect SMTP, Resend, SES, SendGrid, Mailgun, Postmark, or Gmail OAuth with server-side secrets. Sending stays disabled.",
  };
}

export function publicSenderSnapshot(env: NodeJS.ProcessEnv = process.env) {
  const config = detectSenderConfig(env);
  return {
    senderConnected: config.configured,
    provider: config.provider,
    from: config.from,
    code: config.code,
    note: config.note,
  };
}

export async function verifySender(
  env: NodeJS.ProcessEnv = process.env,
): Promise<SenderVerifyResult> {
  const config = detectSenderConfig(env);
  if (!config.configured || !config.provider) {
    return {
      ok: false,
      provider: null,
      from: null,
      code: SENDER_CONFIGURATION_REQUIRED,
      error: "No sender credential is configured. NORO will not invent a successful connection.",
    };
  }
  return {
    ok: true,
    provider: config.provider,
    from: config.from,
    code: "ok",
  };
}

export type SendAttempt = {
  to: string;
  subject: string;
  body: string;
  outreachControl?: { accountId: string; campaignId: string; messageId: string; idempotencyKey: string; unsubscribeUrl: string; replyTo?: string; readiness: import("./outreach/types").OutreachReadiness };
};

export async function sendWithConfiguredProvider(
  attempt: SendAttempt,
  env: NodeJS.ProcessEnv = process.env,
): Promise<
  | { ok: true; provider: SenderProviderId; messageId: string }
  | { ok: false; code: typeof SENDER_CONFIGURATION_REQUIRED; error: string; retryable?: boolean; accepted?: false | "UNKNOWN" }
> {
  if (COLD_EMAIL_DISPATCH_FROZEN) {
    return { ok: false, code: SENDER_CONFIGURATION_REQUIRED, error: "Cold email dispatch is frozen. Nothing was sent.", retryable: false, accepted: false };
  }
  const control = attempt.outreachControl;
  const readiness = control?.readiness;
  if (env.NODE_TEST_CONTEXT || env.NODE_ENV === "test" || env.NORO_OUTREACH_SEND_ENABLED !== "true" || !control || !readiness?.enabled || !readiness.providerUseAllowed || readiness.blockers.length || !readiness.senderVerified || !readiness.spf || !readiness.dkim || !readiness.dmarc || !readiness.postalAddress || !readiness.unsubscribeReady || !readiness.suppressionReady || !readiness.durable || !Number.isFinite(Date.parse(readiness.checkedAt)) || Date.now()-Date.parse(readiness.checkedAt)>3600000 || Date.parse(readiness.checkedAt)>Date.now()) {
    return { ok: false, code: SENDER_CONFIGURATION_REQUIRED, error: "Controlled outreach authorization and verified sender/compliance are required. Sending stays disabled." };
  }
  const verified = await verifySender(env);
  if (!verified.ok) {
    return {
      ok: false,
      code: SENDER_CONFIGURATION_REQUIRED,
      error: verified.error,
    };
  }
  if (verified.provider === "resend") {
    const key = env.RESEND_API_KEY?.trim();
    const from = verified.from;
    if (!key || !from) {
      return {
        ok: false,
        code: SENDER_CONFIGURATION_REQUIRED,
        error: "Resend requires RESEND_API_KEY and RESEND_FROM. Sending stays disabled.",
      };
    }
    const { Resend } = await import("resend");
    const resend = new Resend(key);
    const sent = await resend.emails.send({
      from,
      to: attempt.to,
      subject: attempt.subject,
      text: attempt.body,
      replyTo: control.replyTo,
      headers: { "List-Unsubscribe": `<${control.unsubscribeUrl}>`, "Message-ID": `<${control.messageId}@n0ro.com>` },
      tags: [{ name: "outreach_id", value: control.messageId }],
    }, { idempotencyKey: control.idempotencyKey });
    if (sent.error || !sent.data?.id) {
      return {
        ok: false,
        code: SENDER_CONFIGURATION_REQUIRED,
        error: sent.error?.message ?? "Resend did not return a message id.",
        retryable: sent.error?.statusCode === 429,
        accepted: sent.error?.statusCode === 429 ? false : "UNKNOWN",
      };
    }
    return { ok: true, provider: "resend", messageId: sent.data.id };
  }
  return {
    ok: false,
    code: SENDER_CONFIGURATION_REQUIRED,
    error: `${verified.provider} is detected but the proven send adapter in this revision is Resend only. Sending stays disabled.`,
  };
}

export function campaignStatusAfterDraft(opts: {
  listId: string | null;
  hasEmailStep: boolean;
  senderConnected: boolean;
}): CampaignLifecycleStatus {
  if (!opts.listId || !opts.hasEmailStep) return "DRAFT";
  if (!opts.senderConnected) return "READY";
  return "READY";
}
