export function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "app"
  );
}

export function art(
  path: string,
  kind: string,
  category: import("./types").ProductionArtifact["category"],
  content: string,
  sourceIds: string[] = [],
): import("./types").ProductionArtifact {
  return {
    id: `prod_${path.replace(/[^a-zA-Z0-9]+/g, "_")}`,
    path,
    kind,
    category,
    content,
    sourceIds,
  };
}
