import type { ArtifactRecord, ArtifactType, GeneratorId } from "../types";

export function upsertArtifacts(
  existing: ArtifactRecord[],
  incoming: ArtifactRecord[],
): ArtifactRecord[] {
  const map = new Map(existing.map((a) => [a.id, a]));
  for (const art of incoming) {
    const prev = map.get(art.id);
    if (prev) {
      map.set(art.id, {
        ...art,
        version: prev.version + 1,
        history: [
          ...prev.history.slice(-40),
          ...art.history,
        ],
      });
    } else {
      map.set(art.id, art);
    }
  }
  return [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function findArtifactsByGenerator(
  artifacts: ArtifactRecord[],
  generatorId: GeneratorId,
): ArtifactRecord[] {
  return artifacts.filter((a) => a.generatorId === generatorId);
}

export function findArtifactsByType(
  artifacts: ArtifactRecord[],
  type: ArtifactType,
): ArtifactRecord[] {
  return artifacts.filter((a) => a.type === type);
}

export function findDuplicateArtifactIds(
  artifacts: ArtifactRecord[],
): string[] {
  const seen = new Set<string>();
  const dupes: string[] = [];
  for (const a of artifacts) {
    if (seen.has(a.id)) dupes.push(a.id);
    seen.add(a.id);
  }
  return [...new Set(dupes)];
}
