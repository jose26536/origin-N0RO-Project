import type { BlueprintPayload } from "@/lib/brain/types";
import type { MissingFeature } from "./types";

function mentions(blueprint: BlueprintPayload, pattern: RegExp): boolean {
  const hay = [
    blueprint.business?.businessSummary,
    blueprint.business?.solution,
    blueprint.architecture?.authentication,
    blueprint.architecture?.payments,
    blueprint.architecture?.notifications,
    blueprint.architecture?.storage,
    ...(blueprint.technical?.recommendedFeatures.map((f) => f.name) ?? []),
    ...(blueprint.technical?.integrationNeeds ?? []),
    ...(blueprint.product?.applicationPages.map((p) => p.name) ?? []),
    ...(blueprint.api?.endpoints.map((e) => e.path) ?? []),
    ...(blueprint.database?.tables.map((t) => t.name) ?? []),
  ]
    .filter(Boolean)
    .join(" ");
  return pattern.test(hay);
}

export function detectMissingFeatures(
  blueprint: BlueprintPayload,
): MissingFeature[] {
  const needsUsers =
    (blueprint.technical?.userRoles.length ?? 0) > 0 ||
    mentions(blueprint, /user|account|login|auth/i);

  const catalog: Array<Omit<MissingFeature, "id"> & { test: () => boolean }> = [
    {
      name: "Admin Panel",
      category: "Operations",
      reason: "Multi-role products need internal tooling for support and moderation.",
      recommendation: "Add an admin workspace with audit-safe actions.",
      priority: "high",
      test: () =>
        (blueprint.technical?.userRoles.length ?? 0) > 1 &&
        !mentions(blueprint, /admin|back.?office|console/i),
    },
    {
      name: "Notifications",
      category: "Engagement",
      reason: "Transactional and lifecycle messaging is unspecified.",
      recommendation: "Add email/push provider and templates for core events.",
      priority: "medium",
      test: () =>
        needsUsers &&
        (!blueprint.architecture?.notifications ||
          /none|n\/a|tbd/i.test(blueprint.architecture.notifications)),
    },
    {
      name: "Analytics",
      category: "Growth",
      reason: "No product analytics surface detected for learning loops.",
      recommendation: "Instrument funnel events and an analytics dashboard.",
      priority: "medium",
      test: () => !mentions(blueprint, /analytics|metrics|telemetry|posthog|mixpanel/i),
    },
    {
      name: "Logging",
      category: "Reliability",
      reason: "Structured application logging is not called out.",
      recommendation: "Centralize logs with request IDs across API and workers.",
      priority: "medium",
      test: () => !mentions(blueprint, /logging|logger|structured logs/i),
    },
    {
      name: "Monitoring",
      category: "Reliability",
      reason: "Uptime and performance monitoring are missing from the plan.",
      recommendation: "Add health checks, APM, and alerting on error budgets.",
      priority: "high",
      test: () => !mentions(blueprint, /monitor|uptime|apm|datadog|sentry health/i),
    },
    {
      name: "Backups",
      category: "Data",
      reason: "Backup and restore strategy is not defined.",
      recommendation: "Automate daily backups with restore drills.",
      priority: "high",
      test: () => !mentions(blueprint, /backup|restore|point.?in.?time/i),
    },
    {
      name: "RBAC",
      category: "Security",
      reason: "Multiple roles without an explicit permission model.",
      recommendation: "Define role → permission matrix and enforce in API middleware.",
      priority: "high",
      test: () =>
        (blueprint.technical?.userRoles.length ?? 0) > 1 &&
        !mentions(blueprint, /rbac|permission|role.?based/i),
    },
    {
      name: "Email Service",
      category: "Communications",
      reason: "Account and transactional flows typically need email delivery.",
      recommendation: "Integrate a transactional email provider (e.g. Resend).",
      priority: "medium",
      test: () => needsUsers && !mentions(blueprint, /email|resend|sendgrid|ses/i),
    },
    {
      name: "Error Tracking",
      category: "Reliability",
      reason: "Client/server exception tracking is not planned.",
      recommendation: "Add Sentry (or equivalent) on web and API.",
      priority: "medium",
      test: () => !mentions(blueprint, /sentry|error tracking|exception/i),
    },
    {
      name: "Rate Limiting",
      category: "Security",
      reason: "Public or auth endpoints without abuse controls.",
      recommendation: "Apply IP/user rate limits on auth and write endpoints.",
      priority: "medium",
      test: () =>
        (blueprint.api?.endpoints.length ?? 0) > 0 &&
        !mentions(blueprint, /rate.?limit|throttl|abuse/i),
    },
    {
      name: "File Upload Pipeline",
      category: "Product",
      reason: "Storage exists but upload UX/API may be incomplete.",
      recommendation: "Define signed uploads, virus scanning, and size limits.",
      priority: "low",
      test: () =>
        /s3|upload|blob|storage/i.test(blueprint.architecture?.storage ?? "") &&
        !mentions(blueprint, /signed url|multipart|upload/i),
    },
    {
      name: "Audit Trail",
      category: "Compliance",
      reason: "Admin/actions products benefit from immutable audit logs.",
      recommendation: "Persist who/what/when for sensitive mutations.",
      priority: "low",
      test: () =>
        (blueprint.technical?.userRoles.length ?? 0) > 1 &&
        !mentions(blueprint, /audit/i),
    },
  ];

  return catalog
    .filter((item) => item.test())
    .map((item, index) => ({
      id: `missing-${index + 1}`,
      name: item.name,
      category: item.category,
      reason: item.reason,
      recommendation: item.recommendation,
      priority: item.priority,
    }));
}
