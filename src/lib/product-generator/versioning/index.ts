import type { ProductGenerationSessionPayload } from "../types";

export function nextSessionVersion(
  latestVersion: number | null | undefined,
): number {
  return (latestVersion ?? 0) + 1;
}

export function bumpArtifactVersion(current: number): number {
  return current + 1;
}

export function sessionDiffSummary(
  previous: ProductGenerationSessionPayload | null,
  nextVersion: number,
): string {
  if (!previous) return `Initial Product Generation Session v${nextVersion}`;
  return `Diff v${previous.version} → v${nextVersion}`;
}
