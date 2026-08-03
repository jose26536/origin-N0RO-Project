export function pascal(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("") || "Item";
}

export function camel(name: string): string {
  const p = pascal(name);
  return p.charAt(0).toLowerCase() + p.slice(1);
}

export function kebab(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "item"
  );
}

export function snake(name: string): string {
  return kebab(name).replace(/-/g, "_");
}

export function tsType(domainType: string): string {
  switch (domainType.toLowerCase()) {
    case "identifier":
    case "id":
    case "email":
    case "text":
    case "string":
    case "uuid":
      return "string";
    case "number":
    case "int":
    case "integer":
    case "float":
    case "decimal":
      return "number";
    case "boolean":
    case "bool":
      return "boolean";
    case "date":
    case "datetime":
      return "Date";
    default:
      return "string";
  }
}

export function prismaScalar(domainType: string): string {
  switch (domainType.toLowerCase()) {
    case "number":
    case "int":
    case "integer":
      return "Int";
    case "float":
    case "decimal":
      return "Float";
    case "boolean":
    case "bool":
      return "Boolean";
    case "date":
    case "datetime":
      return "DateTime";
    default:
      return "String";
  }
}

export function changeToken(parts: string[]): string {
  return `tok_${parts.join("|").slice(0, 180)}`;
}

export function fileId(path: string): string {
  return `file_${path.replace(/[^a-zA-Z0-9]+/g, "_")}`;
}
