import type { DatabasePackagePayload } from "@/lib/database-package";
import type { DomainModelPackagePayload } from "@/lib/domain-model";
import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { GeneratedFile } from "../types";
import {
  changeToken,
  fileId,
  pascal,
  prismaScalar,
  snake,
} from "../util";

/** Prisma, SQL, migrations, indexes, relations, seeds — from Database Package + Domain Model. */
export function generateDatabaseFiles(input: {
  databasePackage: DatabasePackagePayload;
  domainModel: DomainModelPackagePayload;
  engineering: EngineeringSessionPayload;
}): GeneratedFile[] {
  const orm =
    input.engineering.databaseArchitecture?.orm?.choice ?? "Prisma";
  const entities = input.domainModel.entities.filter(
    (e) => e.kind === "entity" || e.kind === "aggregate_root",
  );
  const relations = input.domainModel.relationships;

  const prismaModels = entities.map((e) => {
    const fields = e.fields.length
      ? e.fields
      : [{ name: "id", type: "Identifier", required: true }];
    const lines = fields.map((f) => {
      const isId = f.name.toLowerCase() === "id";
      const scalar = prismaScalar(f.type);
      const optional = f.required ? "" : "?";
      const idAttr = isId ? " @id" : "";
      return `  ${snake(f.name)} ${scalar}${optional}${idAttr}`;
    });
    if (!fields.some((f) => f.name.toLowerCase() === "id")) {
      lines.unshift(`  id String @id`);
    }
    return [`model ${pascal(e.name)} {`, ...lines, `}`, ``].join("\n");
  });

  const schema = [
    `// Generated from Database Package + Domain Model`,
    `// ORM decision: ${orm} (Engineering Brain)`,
    `generator client {`,
    `  provider = "prisma-client-js"`,
    `}`,
    ``,
    `datasource db {`,
    `  provider = "sqlite"`,
    `  url      = env("DATABASE_URL")`,
    `}`,
    ``,
    ...prismaModels,
  ].join("\n");

  const createTables = entities.map((e) => {
    const fields = e.fields.length
      ? e.fields
      : [{ name: "id", type: "Identifier", required: true }];
    const cols = fields.map((f) => {
      const sqlT =
        prismaScalar(f.type) === "Int"
          ? "INTEGER"
          : prismaScalar(f.type) === "Boolean"
            ? "INTEGER"
            : prismaScalar(f.type) === "DateTime"
              ? "TEXT"
              : "TEXT";
      const pk = f.name.toLowerCase() === "id" ? " PRIMARY KEY" : "";
      const nn = f.required ? " NOT NULL" : "";
      return `  ${snake(f.name)} ${sqlT}${nn}${pk}`;
    });
    return [
      `CREATE TABLE IF NOT EXISTS ${snake(e.name)} (`,
      cols.join(",\n"),
      `);`,
      ``,
    ].join("\n");
  });

  const indexes = entities.flatMap((e) => {
    const indexed = e.fields.filter((f) =>
      /email|status|name|slug/i.test(f.name),
    );
    return indexed.map(
      (f) =>
        `CREATE INDEX IF NOT EXISTS idx_${snake(e.name)}_${snake(f.name)} ON ${snake(e.name)} (${snake(f.name)});`,
    );
  });

  const relationComments = relations.map(
    (r) =>
      `-- Relation ${r.id}: ${r.type} ${r.fromEntityId} -> ${r.toEntityId} (${r.label})`,
  );

  const seed = entities.slice(0, 5).map((e) => {
    const fields = e.fields.length
      ? e.fields
      : [{ name: "id", type: "Identifier", required: true }];
    const cols = fields.map((f) => snake(f.name)).join(", ");
    const vals = fields
      .map((f) =>
        f.name.toLowerCase() === "id"
          ? `'seed-${snake(e.name)}-1'`
          : prismaScalar(f.type) === "Int"
            ? "1"
            : prismaScalar(f.type) === "Boolean"
              ? "1"
              : `'seed'`,
      )
      .join(", ");
    return `INSERT OR IGNORE INTO ${snake(e.name)} (${cols}) VALUES (${vals});`;
  });

  const files: GeneratedFile[] = [
    {
      id: fileId("implementation/prisma/schema.prisma"),
      path: "implementation/prisma/schema.prisma",
      language: "prisma",
      moduleId: null,
      layer: "database",
      kind: "prisma_schema",
      sourceIds: entities.map((e) => e.id),
      changeToken: changeToken([
        "prisma",
        ...entities.map((e) => e.id),
        ...entities.flatMap((e) => e.fields.map((f) => f.name)),
      ]),
      content: schema,
    },
    {
      id: fileId("implementation/prisma/migrations/001_init.sql"),
      path: "implementation/prisma/migrations/001_init.sql",
      language: "sql",
      moduleId: null,
      layer: "database",
      kind: "migration",
      sourceIds: input.databasePackage.entities.map((e) => e.id),
      changeToken: changeToken(["migration", ...entities.map((e) => e.id)]),
      content: [
        `-- Migration 001 — from Database Package`,
        ...relationComments,
        ``,
        ...createTables,
        ...indexes,
        ``,
      ].join("\n"),
    },
    {
      id: fileId("implementation/prisma/seeds/seed.sql"),
      path: "implementation/prisma/seeds/seed.sql",
      language: "sql",
      moduleId: null,
      layer: "database",
      kind: "seed",
      sourceIds: entities.map((e) => e.id),
      changeToken: changeToken(["seed", ...entities.map((e) => e.id)]),
      content: [`-- Seeds grounded in Domain entities`, ...seed, ``].join("\n"),
    },
    {
      id: fileId("implementation/src/db/indexes.ts"),
      path: "implementation/src/db/indexes.ts",
      language: "typescript",
      moduleId: null,
      layer: "database",
      kind: "indexes",
      sourceIds: entities.map((e) => e.id),
      changeToken: changeToken(["indexes", ...indexes]),
      content: [
        `/** Index declarations mirrored from migration */`,
        `export const databaseIndexes = [`,
        ...indexes.map((i) => `  ${JSON.stringify(i)},`),
        `] as const;`,
        ``,
      ].join("\n"),
    },
    {
      id: fileId("implementation/src/db/relations.ts"),
      path: "implementation/src/db/relations.ts",
      language: "typescript",
      moduleId: null,
      layer: "database",
      kind: "relations",
      sourceIds: relations.map((r) => r.id),
      changeToken: changeToken(relations.map((r) => r.id)),
      content: [
        `/** Relations from Domain Model */`,
        `export const relations = [`,
        ...relations.map(
          (r) =>
            `  { id: "${r.id}", type: "${r.type}", from: "${r.fromEntityId}", to: "${r.toEntityId}", label: ${JSON.stringify(r.label)} },`,
        ),
        `] as const;`,
        ``,
      ].join("\n"),
    },
  ];

  return files;
}
