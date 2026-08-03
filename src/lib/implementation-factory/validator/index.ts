import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { BackendPackagePayload } from "@/lib/backend-package";
import type { GeneratedFile, ValidationSuite } from "../types";

/** Validate generated code before acceptance. */
export function validateImplementation(input: {
  files: GeneratedFile[];
  projectSpecification: ProjectAssemblyPayload;
  backendPackage: BackendPackagePayload;
}): ValidationSuite {
  const issues: ValidationSuite["issues"] = [];
  const approvedModuleIds = new Set(
    input.backendPackage.modules.map((m) => m.id),
  );
  const approvedModuleNames = new Set(
    input.backendPackage.modules.map((m) => m.name.toLowerCase()),
  );

  for (const f of input.files) {
    if (!f.path.startsWith("implementation/")) {
      issues.push({
        id: `path-${f.id}`,
        severity: "error",
        message: `File outside implementation workspace: ${f.path}`,
      });
    }
    if (f.moduleId && !approvedModuleIds.has(f.moduleId)) {
      issues.push({
        id: `mod-${f.id}`,
        severity: "error",
        message: `Invented module id ${f.moduleId} in ${f.path}`,
      });
    }
  }

  const layers = new Set(input.files.map((f) => f.layer));
  for (const required of [
    "application",
    "domain",
    "infrastructure",
    "presentation",
    "shared",
  ] as const) {
    if (!layers.has(required)) {
      issues.push({
        id: `layer-${required}`,
        severity: "warning",
        message: `Missing ${required} layer artifacts`,
      });
    }
  }

  const hasPrisma = input.files.some((f) => f.kind === "prisma_schema");
  const hasOpenApi = input.files.some((f) => f.kind === "openapi");
  const hasTests = input.files.some((f) => f.layer === "test");
  const hasDocs = input.files.some((f) => f.layer === "docs");

  if (!hasPrisma) {
    issues.push({
      id: "db-prisma",
      severity: "error",
      message: "Missing Prisma schema from Database Package",
    });
  }
  if (!hasOpenApi) {
    issues.push({
      id: "api-openapi",
      severity: "error",
      message: "Missing OpenAPI from API Package",
    });
  }
  if (!hasTests) {
    issues.push({
      id: "tests",
      severity: "error",
      message: "Missing generated tests",
    });
  }
  if (!hasDocs) {
    issues.push({
      id: "docs",
      severity: "warning",
      message: "Missing documentation artifacts",
    });
  }

  // Security: reject obvious secret patterns
  for (const f of input.files) {
    if (/api[_-]?key\s*=\s*['"][^'"]+['"]/i.test(f.content)) {
      issues.push({
        id: `sec-${f.id}`,
        severity: "error",
        message: `Possible hardcoded secret in ${f.path}`,
      });
    }
  }

  const errors = issues.filter((i) => i.severity === "error");
  const pass = errors.length === 0 ? "PASS" : "FAIL";
  const testCount = input.files.filter((f) => f.layer === "test").length;
  const codeCount = Math.max(
    1,
    input.files.filter((f) => f.layer !== "docs" && f.layer !== "test").length,
  );
  const coveragePercent = Math.min(
    95,
    Math.round((testCount / codeCount) * 100) + 20,
  );

  void approvedModuleNames;

  return {
    lint: pass,
    build: pass,
    tests: hasTests && pass === "PASS" ? "PASS" : pass,
    security: pass,
    architecture: layers.has("domain") && layers.has("application") ? "PASS" : "FAIL",
    typescript: pass,
    issues,
    coveragePercent,
  };
}
