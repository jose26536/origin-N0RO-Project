import type { BlueprintPayload } from "@/lib/brain/types";
import type {
  BlueprintHealth,
  ReadinessScores,
  ValidationReport,
} from "./types";

const SECTION_KEYS = [
  "business",
  "product",
  "ux",
  "architecture",
  "database",
  "api",
  "roadmap",
  "pricing",
] as const;

export function assessBlueprintHealth(
  blueprint: BlueprintPayload,
  validation: ValidationReport,
  readiness: ReadinessScores,
  approvedSections: string[] = [],
  version = 1,
): BlueprintHealth {
  const present: string[] = [];
  if (blueprint.business) present.push("business");
  if (blueprint.technical) present.push("product");
  if (blueprint.product) present.push("ux");
  if (blueprint.architecture) present.push("architecture");
  if (blueprint.database) present.push("database");
  if (blueprint.api) present.push("api");
  if (blueprint.roadmap) present.push("roadmap");
  if (blueprint.pricing) present.push("pricing");

  const pendingSections = SECTION_KEYS.filter(
    (s) => !approvedSections.includes(s),
  );

  const confidenceScore = Math.round(
    validation.score * 0.45 +
      readiness.overall * 0.4 +
      (present.length / SECTION_KEYS.length) * 100 * 0.15,
  );

  const healthStatus =
    confidenceScore >= 85
      ? "excellent"
      : confidenceScore >= 70
        ? "good"
        : confidenceScore >= 55
          ? "fair"
          : confidenceScore >= 40
            ? "poor"
            : "critical";

  const validationStatus =
    validation.status === "healthy"
      ? "passed"
      : validation.status === "critical"
        ? "failed"
        : "warnings";

  return {
    version,
    healthStatus,
    validationStatus,
    approvedSections: approvedSections.filter((s) =>
      (SECTION_KEYS as readonly string[]).includes(s),
    ),
    pendingSections: [...pendingSections],
    confidenceScore,
    lastValidation: new Date().toISOString(),
  };
}
