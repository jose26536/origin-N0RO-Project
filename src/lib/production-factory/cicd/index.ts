import type { BuildPlanPayload } from "@/lib/build-planner";
import type { ProductionArtifact } from "../types";
import { art, slug } from "../util";

/** GitHub Actions, GitLab CI, Azure Pipelines, CircleCI. */
export function generateCicdArtifacts(input: {
  startupName: string;
  buildPlan: BuildPlanPayload;
}): ProductionArtifact[] {
  const app = slug(input.startupName);
  const phases = [...(input.buildPlan.phases ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((p) => p.name)
    .join(", ");

  return [
    art(
      "production/cicd/github-actions.yml",
      "github_actions",
      "cicd",
      [
        `name: ${app} CI`,
        `on:`,
        `  push:`,
        `    branches: [main]`,
        `  pull_request:`,
        `jobs:`,
        `  build-test:`,
        `    runs-on: ubuntu-latest`,
        `    steps:`,
        `      - uses: actions/checkout@v4`,
        `      - uses: actions/setup-node@v4`,
        `        with:`,
        `          node-version: "22"`,
        `      - run: npm ci`,
        `      - run: npm run lint`,
        `      - run: npm test`,
        `      - run: npm run build`,
        `  # Build Plan phases: ${phases || "n/a"}`,
        ``,
      ].join("\n"),
      ["github", "build-plan"],
    ),
    art(
      "production/cicd/gitlab-ci.yml",
      "gitlab_ci",
      "cicd",
      [
        `stages: [build, test, release]`,
        `build:`,
        `  stage: build`,
        `  script:`,
        `    - npm ci`,
        `    - npm run build`,
        `test:`,
        `  stage: test`,
        `  script:`,
        `    - npm ci`,
        `    - npm run lint`,
        `    - npm test`,
        `release:`,
        `  stage: release`,
        `  script:`,
        `    - echo "Release gated by Production Validator"`,
        `  only: [main]`,
        ``,
      ].join("\n"),
      ["gitlab"],
    ),
    art(
      "production/cicd/azure-pipelines.yml",
      "azure_pipelines",
      "cicd",
      [
        `trigger:`,
        `  - main`,
        `pool:`,
        `  vmImage: ubuntu-latest`,
        `steps:`,
        `  - task: NodeTool@0`,
        `    inputs:`,
        `      versionSpec: "22.x"`,
        `  - script: npm ci`,
        `  - script: npm run lint`,
        `  - script: npm test`,
        `  - script: npm run build`,
        ``,
      ].join("\n"),
      ["azure"],
    ),
    art(
      "production/cicd/circleci.yml",
      "circleci",
      "cicd",
      [
        `version: 2.1`,
        `jobs:`,
        `  build-test:`,
        `    docker:`,
        `      - image: cimg/node:22.0`,
        `    steps:`,
        `      - checkout`,
        `      - run: npm ci`,
        `      - run: npm run lint`,
        `      - run: npm test`,
        `      - run: npm run build`,
        `workflows:`,
        `  main:`,
        `    jobs:`,
        `      - build-test`,
        ``,
      ].join("\n"),
      ["circleci"],
    ),
    art(
      "production/cicd/RELEASE_PIPELINE.md",
      "release_pipeline",
      "cicd",
      [
        `# Release Pipeline`,
        "",
        "1. Build pipeline (lint + compile)",
        "2. Test pipeline (unit/integration)",
        "3. Security + secrets scan",
        "4. Production Validator gate",
        "5. Release pipeline (tag + notes)",
        "",
        `Build Plan phases respected: ${phases || "(none)"}`,
        "",
      ].join("\n"),
      ["build-plan"],
    ),
  ];
}
