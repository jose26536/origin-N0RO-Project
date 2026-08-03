import type { ProductionArtifact, DeploymentPlan } from "../types";
import { art, slug } from "../util";

export function generateDeploymentPlans(input: {
  startupName: string;
}): { plans: DeploymentPlan[]; artifacts: ProductionArtifact[] } {
  const app = slug(input.startupName);
  const plans: DeploymentPlan[] = [
    {
      id: "plan-railway",
      provider: "railway",
      configPaths: ["production/platforms/railway.json"],
      steps: [
        "Connect repo to Railway",
        "Set secrets from production/env/production.env placeholders",
        "Deploy Dockerfile path production/docker/Dockerfile",
        "Verify /health",
      ],
    },
    {
      id: "plan-vercel",
      provider: "vercel",
      configPaths: ["production/platforms/vercel.json"],
      steps: [
        "Import project to Vercel",
        "Apply vercel.json",
        "Inject secrets",
        "Deploy production",
      ],
    },
    {
      id: "plan-aws",
      provider: "aws",
      configPaths: [
        "production/docker/Dockerfile",
        "production/kubernetes/deployment.yaml",
      ],
      steps: [
        "Build and push image to ECR",
        "Apply K8s manifests or ECS task",
        "Attach RDS + ElastiCache per infrastructure doc",
        "Verify health checks",
      ],
    },
    {
      id: "plan-azure",
      provider: "azure",
      configPaths: ["production/cicd/azure-pipelines.yml"],
      steps: [
        "Create Azure Container Apps / AKS target",
        "Run Azure Pipelines",
        "Configure Key Vault secrets",
        "Smoke test /health",
      ],
    },
    {
      id: "plan-gcp",
      provider: "gcp",
      configPaths: ["production/docker/Dockerfile"],
      steps: [
        "Build with Cloud Build",
        "Deploy to Cloud Run or GKE",
        "Attach Cloud SQL + Memorystore",
        "Verify monitoring export",
      ],
    },
    {
      id: "plan-digitalocean",
      provider: "digitalocean",
      configPaths: ["production/docker/docker-compose.yml"],
      steps: [
        "Create App Platform or Droplet + DOKS",
        "Use docker-compose or Helm values",
        "Attach Managed Postgres + Redis",
        "Verify /health",
      ],
    },
    {
      id: "plan-kubernetes",
      provider: "kubernetes",
      configPaths: [
        "production/kubernetes/deployment.yaml",
        "production/kubernetes/service.yaml",
        "production/helm/Chart.yaml",
      ],
      steps: [
        "Build image",
        "helm upgrade --install " + app + " production/helm",
        "Apply service + readiness probes",
        "Verify Grafana dashboards",
      ],
    },
  ];

  const artifacts = [
    art(
      "production/plans/ONE_CLICK_DEPLOYMENT.md",
      "one_click",
      "plan",
      [
        `# One-Click Deployment Plans — ${input.startupName}`,
        "",
        ...plans.flatMap((p) => [
          `## ${p.provider}`,
          ...p.steps.map((s, i) => `${i + 1}. ${s}`),
          `Configs: ${p.configPaths.join(", ")}`,
          "",
        ]),
      ].join("\n"),
      ["plans"],
    ),
    art(
      "production/plans/plans.json",
      "plans_json",
      "plan",
      JSON.stringify({ plans }, null, 2) + "\n",
      ["plans"],
    ),
  ];

  return { plans, artifacts };
}
