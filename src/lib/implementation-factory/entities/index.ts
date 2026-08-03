import type { DomainEntity, DomainModelPackagePayload } from "@/lib/domain-model";
import type { GeneratedFile } from "../types";
import {
  camel,
  changeToken,
  fileId,
  kebab,
  pascal,
  tsType,
} from "../util";

/** Entity / VO / Repository / Service / Factory / Policy / Specification code. */
export function generateEntityFiles(
  domainModel: DomainModelPackagePayload,
): GeneratedFile[] {
  const files: GeneratedFile[] = [];

  for (const entity of domainModel.entities) {
    const name = pascal(entity.name);
    const folder = `implementation/src/domain/${kebab(entity.name)}`;
    const fields = entity.fields.length
      ? entity.fields
      : [{ name: "id", type: "Identifier", required: true }];

    if (entity.kind === "value_object") {
      files.push(
        codeFile({
          path: `${folder}/${name}.ts`,
          layer: "domain",
          kind: "value_object",
          sourceIds: [entity.id],
          moduleId: null,
          content: valueObjectSource(entity, name, fields),
          tokenParts: [entity.id, entity.kind, ...fields.map((f) => f.name)],
        }),
      );
      continue;
    }

    if (entity.kind === "enum") {
      files.push(
        codeFile({
          path: `${folder}/${name}.ts`,
          layer: "domain",
          kind: "enum",
          sourceIds: [entity.id],
          moduleId: null,
          content: enumSource(entity, name, fields),
          tokenParts: [entity.id, "enum", ...fields.map((f) => f.name)],
        }),
      );
      continue;
    }

    files.push(
      codeFile({
        path: `${folder}/${name}.ts`,
        layer: "domain",
        kind: "entity",
        sourceIds: [entity.id],
        moduleId: null,
        content: entitySource(entity, name, fields),
        tokenParts: [entity.id, entity.kind, ...fields.map((f) => `${f.name}:${f.type}`)],
      }),
      codeFile({
        path: `${folder}/I${name}Repository.ts`,
        layer: "domain",
        kind: "repository_interface",
        sourceIds: [entity.id],
        moduleId: null,
        content: repositoryInterfaceSource(name),
        tokenParts: [entity.id, "repo"],
      }),
      codeFile({
        path: `${folder}/${name}Service.ts`,
        layer: "application",
        kind: "service",
        sourceIds: [entity.id],
        moduleId: null,
        content: serviceSource(name),
        tokenParts: [entity.id, "service"],
      }),
      codeFile({
        path: `${folder}/${name}Factory.ts`,
        layer: "domain",
        kind: "factory",
        sourceIds: [entity.id],
        moduleId: null,
        content: factorySource(name, fields),
        tokenParts: [entity.id, "factory"],
      }),
      codeFile({
        path: `${folder}/${name}Policy.ts`,
        layer: "domain",
        kind: "policy",
        sourceIds: [entity.id, ...entity.businessRuleIds],
        moduleId: null,
        content: policySource(entity, name),
        tokenParts: [entity.id, "policy", ...entity.businessRuleIds],
      }),
      codeFile({
        path: `${folder}/${name}Specification.ts`,
        layer: "domain",
        kind: "specification",
        sourceIds: [entity.id],
        moduleId: null,
        content: specificationSource(name),
        tokenParts: [entity.id, "spec"],
      }),
    );
  }

  return files;
}

function codeFile(input: {
  path: string;
  layer: GeneratedFile["layer"];
  kind: string;
  sourceIds: string[];
  moduleId: string | null;
  content: string;
  tokenParts: string[];
}): GeneratedFile {
  return {
    id: fileId(input.path),
    path: input.path,
    language: "typescript",
    moduleId: input.moduleId,
    layer: input.layer,
    kind: input.kind,
    sourceIds: input.sourceIds,
    content: input.content,
    changeToken: changeToken(input.tokenParts),
  };
}

function entitySource(
  entity: DomainEntity,
  name: string,
  fields: DomainEntity["fields"],
): string {
  const props = fields
    .map((f) => `  ${camel(f.name)}${f.required ? "" : "?"}: ${tsType(f.type)};`)
    .join("\n");
  return [
    `/** Domain ${entity.kind} — ${entity.name} (${entity.id}) */`,
    `/** Purpose: ${entity.purpose || entity.description} */`,
    `export type ${name}Props = {`,
    props,
    `};`,
    ``,
    `export class ${name} {`,
    `  constructor(private readonly props: ${name}Props) {}`,
    ``,
    `  static create(props: ${name}Props): ${name} {`,
    `    return new ${name}(props);`,
    `  }`,
    ``,
    `  toJSON(): ${name}Props {`,
    `    return { ...this.props };`,
    `  }`,
    `}`,
    ``,
  ].join("\n");
}

function valueObjectSource(
  entity: DomainEntity,
  name: string,
  fields: DomainEntity["fields"],
): string {
  const props = fields
    .map((f) => `  readonly ${camel(f.name)}: ${tsType(f.type)};`)
    .join("\n");
  return [
    `/** Value Object — ${entity.name} (${entity.id}) */`,
    `export class ${name} {`,
    props,
    `  constructor(props: { ${fields.map((f) => `${camel(f.name)}: ${tsType(f.type)}`).join("; ")} }) {`,
    ...fields.map((f) => `    this.${camel(f.name)} = props.${camel(f.name)};`),
    `  }`,
    `}`,
    ``,
  ].join("\n");
}

function enumSource(
  entity: DomainEntity,
  name: string,
  fields: DomainEntity["fields"],
): string {
  const members = fields.length
    ? fields.map((f) => `  ${pascal(f.name)} = "${f.name}",`)
    : (entity.lifecycle.length
        ? entity.lifecycle
        : ["Active", "Inactive"]
      ).map((s) => `  ${pascal(s)} = "${s}",`);
  return [
    `/** Domain enum — ${entity.name} (${entity.id}) */`,
    `export enum ${name} {`,
    ...members,
    `}`,
    ``,
  ].join("\n");
}

function repositoryInterfaceSource(name: string): string {
  return [
    `import type { ${name} } from "./${name}";`,
    ``,
    `/** Repository interface — grounded in Domain Model only */`,
    `export interface I${name}Repository {`,
    `  findById(id: string): Promise<${name} | null>;`,
    `  save(entity: ${name}): Promise<void>;`,
    `  delete(id: string): Promise<void>;`,
    `}`,
    ``,
  ].join("\n");
}

function serviceSource(name: string): string {
  return [
    `import type { I${name}Repository } from "./I${name}Repository";`,
    `import type { ${name} } from "./${name}";`,
    ``,
    `/** Application service for ${name} */`,
    `export class ${name}Service {`,
    `  constructor(private readonly repo: I${name}Repository) {}`,
    ``,
    `  async get(id: string): Promise<${name} | null> {`,
    `    return this.repo.findById(id);`,
    `  }`,
    ``,
    `  async persist(entity: ${name}): Promise<void> {`,
    `    await this.repo.save(entity);`,
    `  }`,
    `}`,
    ``,
  ].join("\n");
}

function factorySource(
  name: string,
  fields: DomainEntity["fields"],
): string {
  const args = fields
    .map((f) => `${camel(f.name)}: ${tsType(f.type)}`)
    .join(", ");
  const props = fields.map((f) => `      ${camel(f.name)},`).join("\n");
  return [
    `import { ${name} } from "./${name}";`,
    ``,
    `/** Factory for ${name} */`,
    `export class ${name}Factory {`,
    `  static create(${args}): ${name} {`,
    `    return ${name}.create({`,
    props,
    `    });`,
    `  }`,
    `}`,
    ``,
  ].join("\n");
}

function policySource(entity: DomainEntity, name: string): string {
  const rules = entity.validationRules.length
    ? entity.validationRules
    : entity.businessRuleIds.length
      ? entity.businessRuleIds.map((id) => `Rule ${id}`)
      : [`${entity.name} must remain consistent with Domain Model`];
  return [
    `import type { ${name} } from "./${name}";`,
    ``,
    `/** Domain policy for ${name} */`,
    `export class ${name}Policy {`,
    `  static assertValid(entity: ${name}): void {`,
    `    void entity;`,
    ...rules.map((r) => `    // Policy: ${r.replace(/\n/g, " ")}`),
    `  }`,
    `}`,
    ``,
  ].join("\n");
}

function specificationSource(name: string): string {
  return [
    `import type { ${name} } from "./${name}";`,
    ``,
    `/** Specification for ${name} */`,
    `export class ${name}Specification {`,
    `  static isSatisfiedBy(entity: ${name}): boolean {`,
    `    return Boolean(entity);`,
    `  }`,
    `}`,
    ``,
  ].join("\n");
}
