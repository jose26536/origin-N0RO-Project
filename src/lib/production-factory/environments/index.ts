import type { ProductionArtifact } from "../types";
import { art, slug } from "../util";

/** Environment files — secrets placeholders only. */
export function generateEnvironmentArtifacts(input: {
  startupName: string;
}): ProductionArtifact[] {
  const app = slug(input.startupName);
  const common = [
    `# Secrets placeholders only — never commit real secrets`,
    `APP_NAME=${app}`,
    `NODE_ENV=development`,
    `DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/${app}`,
    `REDIS_URL=redis://HOST:6379`,
    `SESSION_SECRET=REPLACE_ME`,
    `NEXTAUTH_SECRET=REPLACE_ME`,
    `S3_BUCKET=REPLACE_ME`,
    `S3_ACCESS_KEY_ID=REPLACE_ME`,
    `S3_SECRET_ACCESS_KEY=REPLACE_ME`,
    `OTEL_EXPORTER_OTLP_ENDPOINT=REPLACE_ME`,
    ``,
  ].join("\n");

  return [
    art(
      "production/env/.env.example",
      "env_example",
      "env",
      common.replace("NODE_ENV=development", "NODE_ENV=development"),
      ["env"],
    ),
    art(
      "production/env/development.env",
      "env_dev",
      "env",
      common,
      ["env"],
    ),
    art(
      "production/env/staging.env",
      "env_staging",
      "env",
      common.replace("NODE_ENV=development", "NODE_ENV=staging"),
      ["env"],
    ),
    art(
      "production/env/production.env",
      "env_prod",
      "env",
      common.replace("NODE_ENV=development", "NODE_ENV=production"),
      ["env"],
    ),
  ];
}
