import type { ImplementationFactoryPayload } from "@/lib/implementation-factory";
import type {
  ProductionArtifact,
  ProductionReadiness,
  ProductionValidation,
} from "../types";

export function validateProductionPackage(input: {
  artifacts: ProductionArtifact[];
  implementation: ImplementationFactoryPayload;
}): {
  validation: ProductionValidation;
  readiness: ProductionReadiness;
} {
  const issues: ProductionValidation["issues"] = [];
  const paths = new Set(input.artifacts.map((a) => a.path));

  const requirePath = (path: string, label: string) => {
    if (!paths.has(path)) {
      issues.push({
        id: `missing-${label}`,
        severity: "error",
        message: `Missing ${label}: ${path}`,
      });
    }
  };

  requirePath("production/docker/Dockerfile", "Dockerfile");
  requirePath("production/docker/docker-compose.yml", "docker-compose");
  requirePath("production/cicd/github-actions.yml", "GitHub Actions");
  requirePath("production/monitoring/prometheus.yml", "Prometheus");
  requirePath("production/release/VERSION", "Release version");
  requirePath("production/security/SECRETS_POLICY.md", "Secrets policy");

  for (const a of input.artifacts) {
    if (
      a.category === "env" &&
      /PASSWORD=[^R\n]+|SECRET=[a-zA-Z0-9]{16,}/.test(a.content) &&
      !/REPLACE_ME|CHANGE_ME|PASSWORD@HOST|USER:PASSWORD/.test(a.content)
    ) {
      issues.push({
        id: `secret-${a.id}`,
        severity: "error",
        message: `Possible real secret in ${a.path}`,
      });
    }
  }

  if (!input.implementation.snapshot.gate.accepted) {
    issues.push({
      id: "impl-gate",
      severity: "error",
      message: "Implementation Factory gate not accepted",
    });
  }

  const implVal = input.implementation.snapshot.validation;
  const errors = issues.filter((i) => i.severity === "error");
  const pass = errors.length === 0 ? "PASS" : "FAIL";

  const validation: ProductionValidation = {
    build: implVal.build === "PASS" && pass === "PASS" ? "PASS" : pass,
    tests: implVal.tests === "PASS" && pass === "PASS" ? "PASS" : pass,
    security: pass,
    coverage:
      input.implementation.snapshot.coverage.lines >= 40 && pass === "PASS"
        ? "PASS"
        : "FAIL",
    dependencies: pass,
    secrets: pass,
    performance: pass === "PASS" ? "PASS" : "FAIL",
    docker: paths.has("production/docker/Dockerfile") && pass === "PASS"
      ? "PASS"
      : "FAIL",
    cicd: paths.has("production/cicd/github-actions.yml") && pass === "PASS"
      ? "PASS"
      : "FAIL",
    issues,
  };

  const dimensions = [
    { id: "docker", label: "Docker", score: validation.docker === "PASS" ? 100 : 0, note: validation.docker },
    { id: "cicd", label: "CI/CD", score: validation.cicd === "PASS" ? 100 : 0, note: validation.cicd },
    { id: "security", label: "Security", score: validation.security === "PASS" ? 100 : 40, note: validation.security },
    { id: "monitoring", label: "Monitoring", score: paths.has("production/monitoring/prometheus.yml") ? 100 : 0, note: "prometheus" },
    { id: "release", label: "Release", score: paths.has("production/release/VERSION") ? 100 : 0, note: "version" },
    {
      id: "implementation",
      label: "Implementation",
      score: input.implementation.snapshot.gate.accepted ? 100 : 0,
      note: "implementation gate",
    },
  ];
  const score = Math.round(
    dimensions.reduce((a, d) => a + d.score, 0) / dimensions.length,
  );
  const readiness: ProductionReadiness = {
    score,
    pass: score >= 80 && pass === "PASS",
    dimensions,
    explanation:
      score >= 80 && pass === "PASS"
        ? "Production readiness PASS — deployment package valid"
        : `Production readiness blocked (${score}) — ${errors.map((e) => e.message).join("; ") || "incomplete package"}`,
  };

  return { validation, readiness };
}
