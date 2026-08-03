import type { ImplementationFactoryPayload } from "@/lib/implementation-factory";
import type { BuildPlanPayload } from "@/lib/build-planner";
import type { ProductionArtifact, ReleasePackage } from "../types";
import { art } from "../util";

export function generateReleasePackage(input: {
  startupName: string;
  implementation: ImplementationFactoryPayload;
  buildPlan: BuildPlanPayload;
  version: number;
}): { release: ReleasePackage; artifacts: ProductionArtifact[] } {
  const semver = `1.${input.version}.0`;
  const release: ReleasePackage = {
    version: semver,
    changelog: [
      `Production Factory package for ${input.startupName}`,
      `Implementation files: ${input.implementation.snapshot.stats.fileCount}`,
      `Build Plan v${input.buildPlan.version} respected`,
      "Deployment, CI/CD, monitoring, and security packages generated",
    ],
    releaseNotes: [
      `Release ${semver}`,
      "Automated production deployment package",
      "No business logic invented — configs from Engineering Brain + Implementation Factory",
      `Modules covered: ${input.implementation.snapshot.stats.moduleCount}`,
    ],
    migrationGuide: [
      "1. Review production/env/*.env placeholders and inject secrets",
      "2. Run CI pipeline until Production Validator PASS",
      "3. Apply database migrations from Implementation Factory",
      "4. Deploy using chosen one-click plan (Railway/Vercel/K8s/…)",
      "5. Verify /health and Grafana dashboards",
    ],
  };

  const artifacts = [
    art(
      "production/release/VERSION",
      "version",
      "release",
      `${semver}\n`,
      ["release"],
    ),
    art(
      "production/release/CHANGELOG.md",
      "changelog",
      "release",
      [`# Changelog`, "", ...release.changelog.map((c) => `- ${c}`), ""].join(
        "\n",
      ),
      ["release"],
    ),
    art(
      "production/release/RELEASE_NOTES.md",
      "release_notes",
      "release",
      [`# Release Notes — ${semver}`, "", ...release.releaseNotes.map((n) => `- ${n}`), ""].join(
        "\n",
      ),
      ["release"],
    ),
    art(
      "production/release/MIGRATION_GUIDE.md",
      "migration_guide",
      "release",
      [`# Migration Guide`, "", ...release.migrationGuide.map((s, i) => `${i + 1}. ${s.replace(/^\d+\.\s*/, "")}`), ""].join(
        "\n",
      ),
      ["release"],
    ),
  ];

  return { release, artifacts };
}
