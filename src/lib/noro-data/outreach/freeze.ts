/** Cold email stays frozen regardless of env, credentials, readiness or UI state. Lifting it requires a reviewed code change. */
export const COLD_EMAIL_DISPATCH_FROZEN = true as const;
export const COLD_EMAIL_FROZEN_CODE = "cold_email_dispatch_frozen";
