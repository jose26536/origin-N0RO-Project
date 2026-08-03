import { createHash } from "node:crypto";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function checksumArtifact(parts: {
  id: string;
  name: string;
  type: string;
  path: string;
  content: string | null;
  version: number;
}): string {
  return sha256(
    [
      parts.id,
      parts.name,
      parts.type,
      parts.path,
      parts.version,
      parts.content ?? "",
    ].join("|"),
  );
}

export function detectDuplicateChecksums(
  items: Array<{ id: string; checksum: string }>,
): string[] {
  const byChecksum = new Map<string, string[]>();
  for (const item of items) {
    const list = byChecksum.get(item.checksum) ?? [];
    list.push(item.id);
    byChecksum.set(item.checksum, list);
  }
  return [...byChecksum.values()]
    .filter((ids) => ids.length > 1)
    .flat();
}
