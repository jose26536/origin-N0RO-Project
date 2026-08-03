import { generateDeploymentArtifacts } from "../deployment";
import { generateCicdArtifacts } from "../cicd";
import { generateEnvironmentArtifacts } from "../environments";
import { generateInfrastructureArtifacts } from "../infrastructure";
import { generateMonitoringArtifacts } from "../monitoring";
import { generateSecurityArtifacts } from "../security";
import { generateReleasePackage } from "../releases";
import { generateDeploymentPlans } from "../plans";
import { validateProductionPackage } from "../validator";
import type {
  ProductionFactoryInputs,
  ProductionSnapshot,
} from "../types";
import { art } from "../util";

export function assembleProductionFactory(
  input: ProductionFactoryInputs,
): ProductionSnapshot {
  const deployment = generateDeploymentArtifacts({
    startupName: input.startupName,
    engineering: input.engineeringSession,
  });
  const cicd = generateCicdArtifacts({
    startupName: input.startupName,
    buildPlan: input.buildPlan,
  });
  const envs = generateEnvironmentArtifacts({
    startupName: input.startupName,
  });
  const infra = generateInfrastructureArtifacts({
    engineering: input.engineeringSession,
  });
  const monitoring = generateMonitoringArtifacts({
    startupName: input.startupName,
  });
  const security = generateSecurityArtifacts({
    engineering: input.engineeringSession,
  });
  const release = generateReleasePackage({
    startupName: input.startupName,
    implementation: input.implementationFactory,
    buildPlan: input.buildPlan,
    version: (input.previous?.version ?? 0) + 1,
  });
  const plans = generateDeploymentPlans({
    startupName: input.startupName,
  });

  const overview = art(
    "production/README.md",
    "readme",
    "docs",
    [
      `# Production Factory — ${input.startupName}`,
      "",
      "Production deployment package generated from Implementation Factory + Engineering Brain.",
      "No business logic invented.",
      "",
      "## Contents",
      "- Docker / Compose / Kubernetes / Helm",
      "- Platform configs (Railway, Vercel, Fly, Coolify, Render)",
      "- CI/CD (GitHub, GitLab, Azure, CircleCI)",
      "- Environments (placeholders only)",
      "- Infrastructure definition",
      "- Monitoring + Security + Releases",
      "- One-click deployment plans",
      "",
    ].join("\n"),
    ["docs"],
  );

  const artifacts = [
    overview,
    ...deployment,
    ...cicd,
    ...envs,
    ...infra.artifacts,
    ...monitoring.artifacts,
    ...security.artifacts,
    ...release.artifacts,
    ...plans.artifacts,
  ];

  const { validation, readiness } = validateProductionPackage({
    artifacts,
    implementation: input.implementationFactory,
  });

  return {
    noBusinessLogicInvented: true,
    respectsEngineeringBrain: true,
    artifacts,
    infrastructure: infra.components,
    deploymentTargets: [
      "docker",
      "kubernetes",
      "railway",
      "vercel",
      "fly",
      "coolify",
      "render",
    ],
    cicdProviders: ["github-actions", "gitlab-ci", "azure-pipelines", "circleci"],
    monitoring: monitoring.items,
    securityControls: security.controls,
    release: release.release,
    plans: plans.plans,
    validation,
    readiness,
    gate: {
      accepted: readiness.pass,
      reason: readiness.explanation,
    },
    stats: {
      artifactCount: artifacts.length,
      dockerFiles: artifacts.filter((a) => a.category === "docker").length,
      cicdFiles: artifacts.filter((a) => a.category === "cicd").length,
      monitoringFiles: artifacts.filter((a) => a.category === "monitoring")
        .length,
      planCount: plans.plans.length,
    },
  };
}
