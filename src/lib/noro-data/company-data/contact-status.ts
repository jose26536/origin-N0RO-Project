/** Contact verification statuses — only claim what was actually performed. */
export const CONTACT_STATUSES = [
  "DISCOVERED",
  "SOURCE_CONFIRMED",
  "SYNTAX_VALID",
  "MAILBOX_VERIFIED",
  "UNVERIFIED",
] as const;

export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export function isContactStatus(value: string): value is ContactStatus {
  return (CONTACT_STATUSES as readonly string[]).includes(value);
}

/** Never promote to MAILBOX_VERIFIED without a real mailbox probe result. */
export function assertNotFabricatedMailbox(status: ContactStatus, mailboxProbeOk: boolean): ContactStatus {
  if (status === "MAILBOX_VERIFIED" && !mailboxProbeOk) {
    throw new Error("mailbox_verified_requires_probe");
  }
  return status;
}
