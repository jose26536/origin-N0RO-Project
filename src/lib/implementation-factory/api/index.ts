import type { ApiPackagePayload } from "@/lib/api-package";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { GeneratedFile } from "../types";
import { camel, changeToken, fileId, kebab, pascal, tsType } from "../util";

/** Controllers, routes, validation, DTOs, OpenAPI, error handling from API Package. */
export function generateApiFiles(input: {
  apiPackage: ApiPackagePayload;
  domainModel: DomainModelPackagePayload;
}): GeneratedFile[] {
  const files: GeneratedFile[] = [];
  const resources = [...input.apiPackage.resources].sort((a, b) =>
    a.id.localeCompare(b.id),
  );

  for (const resource of resources) {
    const Name = pascal(resource.name);
    const base = `implementation/src/api/${kebab(resource.name)}`;
    const entity = resource.entityId
      ? input.domainModel.entities.find((e) => e.id === resource.entityId)
      : null;
    const fields = entity?.fields?.length
      ? entity.fields
      : [{ name: "id", type: "Identifier", required: true }];

    const ops = input.apiPackage.operations.filter(
      (o) => o.resourceId === resource.id,
    );
    const contracts = input.apiPackage.contracts.filter(
      (c) => c.resourceId === resource.id,
    );

    files.push({
      id: fileId(`${base}/dto.ts`),
      path: `${base}/dto.ts`,
      language: "typescript",
      moduleId: null,
      layer: "api",
      kind: "dto",
      sourceIds: [resource.id, ...contracts.map((c) => c.id)],
      changeToken: changeToken([resource.id, "dto", ...fields.map((f) => f.name)]),
      content: [
        `/** DTOs for ${resource.name} — from API Package contracts */`,
        `export type ${Name}InputDto = {`,
        ...fields.map(
          (f) =>
            `  ${camel(f.name)}${f.required ? "" : "?"}: ${tsType(f.type)};`,
        ),
        `};`,
        ``,
        `export type ${Name}OutputDto = ${Name}InputDto & { id: string };`,
        ``,
        ...contracts.map(
          (c) =>
            `/** Contract ${c.kind}: ${c.name} — ${c.description.replace(/\n/g, " ")} */`,
        ),
        ``,
      ].join("\n"),
    });

    files.push({
      id: fileId(`${base}/validation.ts`),
      path: `${base}/validation.ts`,
      language: "typescript",
      moduleId: null,
      layer: "api",
      kind: "validation",
      sourceIds: [resource.id],
      changeToken: changeToken([resource.id, "validation"]),
      content: [
        `import type { ${Name}InputDto } from "./dto";`,
        ``,
        `export function validate${Name}Input(input: ${Name}InputDto): string[] {`,
        `  const errors: string[] = [];`,
        ...fields
          .filter((f) => f.required)
          .map(
            (f) =>
              `  if (input.${camel(f.name)} === undefined || input.${camel(f.name)} === null) errors.push("${camel(f.name)} is required");`,
          ),
        `  return errors;`,
        `}`,
        ``,
      ].join("\n"),
    });

    files.push({
      id: fileId(`${base}/controller.ts`),
      path: `${base}/controller.ts`,
      language: "typescript",
      moduleId: null,
      layer: "api",
      kind: "controller",
      sourceIds: [resource.id, ...ops.map((o) => o.id)],
      changeToken: changeToken([resource.id, "controller", ...ops.map((o) => o.kind)]),
      content: [
        `import type { ${Name}InputDto, ${Name}OutputDto } from "./dto";`,
        `import { validate${Name}Input } from "./validation";`,
        `import { ApiError } from "../errors";`,
        ``,
        `/** Controller for ${resource.name} (${resource.id}) */`,
        `export class ${Name}Controller {`,
        ...ops.map((op) => {
          const method = methodFor(op.kind);
          return [
            `  async ${camel(op.name)}(input?: ${Name}InputDto): Promise<${Name}OutputDto | ${Name}OutputDto[] | void> {`,
            `    if (input) {`,
            `      const errors = validate${Name}Input(input);`,
            `      if (errors.length) throw new ApiError(400, errors.join("; "));`,
            `    }`,
            `    // Operation ${op.kind}: ${op.description.replace(/\n/g, " ")}`,
            `    return ${method === "delete" ? "undefined" : `({ id: "generated", ...(input ?? {}) } as ${Name}OutputDto)`};`,
            `  }`,
          ].join("\n");
        }),
        `}`,
        ``,
      ].join("\n"),
    });

    files.push({
      id: fileId(`${base}/routes.ts`),
      path: `${base}/routes.ts`,
      language: "typescript",
      moduleId: null,
      layer: "api",
      kind: "routes",
      sourceIds: [resource.id, ...ops.map((o) => o.id)],
      changeToken: changeToken([resource.id, "routes"]),
      content: [
        `import { ${Name}Controller } from "./controller";`,
        ``,
        `export type RouteDef = { method: string; path: string; operation: string };`,
        ``,
        `export const ${camel(resource.name)}Routes: RouteDef[] = [`,
        ...ops.map((op) => {
          const method = methodFor(op.kind).toUpperCase();
          const path =
            op.kind === "read" || op.kind === "update" || op.kind === "delete"
              ? `/api/${kebab(resource.name)}/:id`
              : `/api/${kebab(resource.name)}`;
          return `  { method: "${method}", path: "${path}", operation: "${op.name}" },`;
        }),
        `];`,
        ``,
        `export const ${camel(resource.name)}Controller = new ${Name}Controller();`,
        ``,
      ].join("\n"),
    });
  }

  files.push({
    id: fileId("implementation/src/api/errors.ts"),
    path: "implementation/src/api/errors.ts",
    language: "typescript",
    moduleId: null,
    layer: "api",
    kind: "error_handling",
    sourceIds: ["api-errors"],
    changeToken: changeToken(["api-errors"]),
    content: [
      `export class ApiError extends Error {`,
      `  constructor(public readonly status: number, message: string) {`,
      `    super(message);`,
      `    this.name = "ApiError";`,
      `  }`,
      `}`,
      ``,
    ].join("\n"),
  });

  files.push({
    id: fileId("implementation/openapi.yaml"),
    path: "implementation/openapi.yaml",
    language: "yaml",
    moduleId: null,
    layer: "api",
    kind: "openapi",
    sourceIds: resources.map((r) => r.id),
    changeToken: changeToken(resources.map((r) => r.id)),
    content: openApiYaml(input.apiPackage),
  });

  return files;
}

function methodFor(kind: string): string {
  switch (kind) {
    case "create":
      return "post";
    case "update":
      return "put";
    case "delete":
      return "delete";
    case "search":
    case "read":
    default:
      return "get";
  }
}

function openApiYaml(api: ApiPackagePayload): string {
  const paths: string[] = [];
  for (const r of api.resources) {
    const ops = api.operations.filter((o) => o.resourceId === r.id);
    const base = `/api/${kebab(r.name)}`;
    paths.push(`  ${base}:`);
    for (const op of ops.filter((o) => !["read", "update", "delete"].includes(o.kind))) {
      paths.push(`    ${methodFor(op.kind)}:`);
      paths.push(`      operationId: ${op.name}`);
      paths.push(`      summary: ${JSON.stringify(op.description.slice(0, 120))}`);
      paths.push(`      responses:`);
      paths.push(`        "200":`);
      paths.push(`          description: OK`);
    }
    if (ops.some((o) => ["read", "update", "delete"].includes(o.kind))) {
      paths.push(`  ${base}/{id}:`);
      for (const op of ops.filter((o) =>
        ["read", "update", "delete"].includes(o.kind),
      )) {
        paths.push(`    ${methodFor(op.kind)}:`);
        paths.push(`      operationId: ${op.name}`);
        paths.push(`      summary: ${JSON.stringify(op.description.slice(0, 120))}`);
        paths.push(`      responses:`);
        paths.push(`        "200":`);
        paths.push(`          description: OK`);
      }
    }
  }

  return [
    `openapi: 3.0.3`,
    `info:`,
    `  title: Generated API`,
    `  version: "${api.version}"`,
    `  description: OpenAPI generated only from approved API Package`,
    `paths:`,
    ...(paths.length ? paths : [`  /health:`, `    get:`, `      summary: health`, `      responses:`, `        "200":`, `          description: OK`]),
    ``,
  ].join("\n");
}
