import type { DomainEntity, DomainRelationship } from "./types";

export function buildErDiagramMermaid(
  entities: DomainEntity[],
  relationships: DomainRelationship[],
): string {
  const structural = entities.filter(
    (e) => e.kind === "entity" || e.kind === "aggregate_root",
  );
  const byId = new Map(entities.map((e) => [e.id, e]));

  const lines = ["erDiagram"];

  for (const ent of structural) {
    lines.push(`  ${sanitize(ent.name)} {`);
    for (const field of ent.fields.slice(0, 6)) {
      lines.push(
        `    ${sanitizeType(field.type)} ${sanitize(field.name)}${field.required ? " PK" : ""}`,
      );
    }
    lines.push("  }");
  }

  for (const rel of relationships) {
    const from = byId.get(rel.fromEntityId);
    const to = byId.get(rel.toEntityId);
    if (!from || !to) continue;
    if (
      (from.kind !== "entity" && from.kind !== "aggregate_root") ||
      (to.kind !== "entity" && to.kind !== "aggregate_root")
    ) {
      continue;
    }
    lines.push(
      `  ${sanitize(from.name)} ${mermaidCard(rel.type)} ${sanitize(to.name)} : "${rel.label}"`,
    );
  }

  return lines.join("\n");
}

function mermaidCard(type: DomainRelationship["type"]): string {
  switch (type) {
    case "one_to_one":
      return "||--||";
    case "one_to_many":
      return "||--o{";
    case "many_to_many":
      return "}o--o{";
    case "composition":
      return "||--|{";
    case "aggregation":
      return "||--o|";
    case "inheritance":
      return "||--||";
    default:
      return "||--o{";
  }
}

function sanitize(name: string) {
  return name.replace(/[^a-zA-Z0-9_]/g, "_");
}

function sanitizeType(type: string) {
  return type.replace(/[^a-zA-Z0-9_]/g, "_");
}
