import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { ProductionArtifact } from "../types";
import { art } from "../util";

export function generateSecurityArtifacts(input: {
  engineering: EngineeringSessionPayload;
}): { artifacts: ProductionArtifact[]; controls: string[] } {
  const controls = [
    "CSP",
    "Security headers",
    "Rate limiting",
    "Secrets policy",
    "Backup strategy",
    "Disaster recovery",
  ];

  const authNote =
    input.engineering.securityArchitecture
      ? "Aligned with Security Architecture decision"
      : "Aligned with Engineering Brain defaults";

  const artifacts = [
    art(
      "production/security/headers.json",
      "headers",
      "security",
      JSON.stringify(
        {
          "Content-Security-Policy":
            "default-src 'self'; frame-ancestors 'none'; object-src 'none'",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "strict-origin-when-cross-origin",
          "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
          "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
        },
        null,
        2,
      ) + "\n",
      ["security"],
    ),
    art(
      "production/security/rate-limiting.json",
      "rate_limit",
      "security",
      JSON.stringify(
        {
          windowMs: 60000,
          maxRequestsPerIp: 120,
          authEndpointsMax: 20,
          note: authNote,
        },
        null,
        2,
      ) + "\n",
      ["security"],
    ),
    art(
      "production/security/SECRETS_POLICY.md",
      "secrets_policy",
      "security",
      [
        `# Secrets Policy`,
        "",
        "- Store secrets only in platform secret managers",
        "- `.env` files contain placeholders only",
        "- Rotate SESSION_SECRET / NEXTAUTH_SECRET regularly",
        "- CI must fail if real secrets are committed",
        "",
      ].join("\n"),
      ["security"],
    ),
    art(
      "production/security/BACKUP.md",
      "backup",
      "security",
      [
        `# Backup Strategy`,
        "",
        "- Daily database snapshots",
        "- Object storage versioning enabled",
        "- Retain backups per compliance requirements",
        "- Test restore quarterly",
        "",
      ].join("\n"),
      ["security"],
    ),
    art(
      "production/security/DISASTER_RECOVERY.md",
      "dr",
      "security",
      [
        `# Disaster Recovery Plan`,
        "",
        "1. Detect outage via health + monitoring alerts",
        "2. Fail over to standby region / redeploy from last good image",
        "3. Restore database from latest verified snapshot",
        "4. Validate /health and critical flows",
        "5. Post-incident review — no architecture redesign in hot path",
        "",
      ].join("\n"),
      ["security"],
    ),
  ];

  return { artifacts, controls };
}
