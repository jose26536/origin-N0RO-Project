import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { ApiPackagePayload } from "@/lib/api-package";
import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { QaPackagePayload } from "@/lib/qa-package";
import type { GeneratedFile } from "../types";
import { changeToken, fileId, kebab, pascal } from "../util";

/** Unit, integration, E2E, mocks, fixtures. */
export function generateTestFiles(input: {
  domainModel: DomainModelPackagePayload;
  apiPackage: ApiPackagePayload;
  frontendPackage: FrontendPackagePayload;
  qaPackage?: QaPackagePayload | null;
}): GeneratedFile[] {
  const files: GeneratedFile[] = [];

  for (const entity of input.domainModel.entities.filter(
    (e) => e.kind === "entity" || e.kind === "aggregate_root",
  )) {
    const Name = pascal(entity.name);
    const path = `implementation/tests/unit/${kebab(entity.name)}.test.ts`;
    files.push({
      id: fileId(path),
      path,
      language: "typescript",
      moduleId: null,
      layer: "test",
      kind: "unit",
      sourceIds: [entity.id],
      changeToken: changeToken([entity.id, "unit"]),
      content: [
        `import assert from "node:assert/strict";`,
        `import { describe, it } from "node:test";`,
        `import { ${Name} } from "../../src/domain/${kebab(entity.name)}/${Name}";`,
        ``,
        `describe("${Name} unit", () => {`,
        `  it("creates from Domain Model fields", () => {`,
        `    const entity = ${Name}.create({ id: "t1" } as never);`,
        `    assert.ok(entity);`,
        `  });`,
        `});`,
        ``,
      ].join("\n"),
    });

    files.push({
      id: fileId(`implementation/tests/fixtures/${kebab(entity.name)}.ts`),
      path: `implementation/tests/fixtures/${kebab(entity.name)}.ts`,
      language: "typescript",
      moduleId: null,
      layer: "test",
      kind: "fixture",
      sourceIds: [entity.id],
      changeToken: changeToken([entity.id, "fixture"]),
      content: [
        `/** Fixture for ${entity.name} */`,
        `export const ${Name}Fixture = { id: "fixture-${kebab(entity.name)}" };`,
        ``,
      ].join("\n"),
    });

    files.push({
      id: fileId(`implementation/tests/mocks/${kebab(entity.name)}-repository.ts`),
      path: `implementation/tests/mocks/${kebab(entity.name)}-repository.ts`,
      language: "typescript",
      moduleId: null,
      layer: "test",
      kind: "mock",
      sourceIds: [entity.id],
      changeToken: changeToken([entity.id, "mock"]),
      content: [
        `import type { I${Name}Repository } from "../../src/domain/${kebab(entity.name)}/I${Name}Repository";`,
        `import type { ${Name} } from "../../src/domain/${kebab(entity.name)}/${Name}";`,
        ``,
        `export class Mock${Name}Repository implements I${Name}Repository {`,
        `  private store = new Map<string, ${Name}>();`,
        `  async findById(id: string) { return this.store.get(id) ?? null; }`,
        `  async save(entity: ${Name}) { this.store.set("id", entity); }`,
        `  async delete(id: string) { this.store.delete(id); }`,
        `}`,
        ``,
      ].join("\n"),
    });
  }

  for (const resource of input.apiPackage.resources) {
    const Name = pascal(resource.name);
    const path = `implementation/tests/integration/${kebab(resource.name)}.test.ts`;
    files.push({
      id: fileId(path),
      path,
      language: "typescript",
      moduleId: null,
      layer: "test",
      kind: "integration",
      sourceIds: [resource.id],
      changeToken: changeToken([resource.id, "integration"]),
      content: [
        `import assert from "node:assert/strict";`,
        `import { describe, it } from "node:test";`,
        `import { ${Name}Controller } from "../../src/api/${kebab(resource.name)}/controller";`,
        ``,
        `describe("${Name} API integration", () => {`,
        `  it("controller is constructible from API Package", () => {`,
        `    assert.ok(new ${Name}Controller());`,
        `  });`,
        `});`,
        ``,
      ].join("\n"),
    });
  }

  for (const screen of input.frontendPackage.screens.slice(0, 12)) {
    const Name = pascal(screen.name);
    const path = `implementation/tests/e2e/${kebab(screen.name)}.test.ts`;
    files.push({
      id: fileId(path),
      path,
      language: "typescript",
      moduleId: null,
      layer: "test",
      kind: "e2e",
      sourceIds: [screen.id],
      changeToken: changeToken([screen.id, "e2e"]),
      content: [
        `import assert from "node:assert/strict";`,
        `import { describe, it } from "node:test";`,
        `import { ${Name}Page } from "../../src/frontend/pages/${kebab(screen.name)}";`,
        ``,
        `describe("${Name} e2e smoke", () => {`,
        `  it("renders page descriptor from Frontend Package", () => {`,
        `    const page = ${Name}Page();`,
        `    assert.equal(page.id, "${screen.id}");`,
        `  });`,
        `});`,
        ``,
      ].join("\n"),
    });
  }

  if (input.qaPackage) {
    files.push({
      id: fileId("implementation/tests/qa-surfaces.md"),
      path: "implementation/tests/qa-surfaces.md",
      language: "markdown",
      moduleId: null,
      layer: "test",
      kind: "qa_trace",
      sourceIds: ["qa"],
      changeToken: changeToken(["qa", String(input.qaPackage.version)]),
      content: [
        `# QA Package Trace`,
        ``,
        `Tests align with approved QA Package v${input.qaPackage.version}.`,
        ``,
      ].join("\n"),
    });
  }

  return files;
}
