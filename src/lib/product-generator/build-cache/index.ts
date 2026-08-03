import type { ArtifactRecord, CacheEntry, GeneratorId } from "../types";

export function buildCacheKey(
  generatorId: GeneratorId,
  contextChecksum: string,
): string {
  return `${generatorId}:${contextChecksum}`;
}

export function findCacheHit(
  cache: CacheEntry[],
  generatorId: GeneratorId,
  contextChecksum: string,
): CacheEntry | null {
  const keyChecksum = checksum(buildCacheKey(generatorId, contextChecksum));
  return (
    cache.find(
      (c) => c.generatorId === generatorId && c.checksum === keyChecksum,
    ) ?? null
  );
}

export function rememberCache(
  cache: CacheEntry[],
  generatorId: GeneratorId,
  contextChecksum: string,
  artifacts: ArtifactRecord[],
): CacheEntry[] {
  const entry: CacheEntry = {
    checksum: checksum(buildCacheKey(generatorId, contextChecksum)),
    generatorId,
    artifactIds: artifacts.map((a) => a.id),
    createdAt: new Date().toISOString(),
  };
  return [
    entry,
    ...cache.filter(
      (c) =>
        !(c.generatorId === generatorId && c.checksum === entry.checksum),
    ),
  ].slice(0, 200);
}

export function resolveCachedArtifacts(
  artifacts: ArtifactRecord[],
  entry: CacheEntry,
): ArtifactRecord[] {
  const set = new Set(entry.artifactIds);
  return artifacts.filter((a) => set.has(a.id));
}

function checksum(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return `k${Math.abs(hash).toString(16)}`;
}
