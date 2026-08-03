import type { UniversalArtifact } from "../types";

export function renderArtifactPreview(
  artifact: UniversalArtifact,
  maxChars = 2000,
): string {
  const header = [
    `# ${artifact.name}`,
    `type: ${artifact.type}`,
    `path: ${artifact.metadata.path}`,
    `generator: ${artifact.generator}`,
    `checksum: ${artifact.checksum.slice(0, 12)}…`,
    "",
  ].join("\n");

  if (artifact.content == null) {
    return `${header}(no content — folder/binary placeholder)\n`;
  }

  const body =
    artifact.content.length > maxChars
      ? `${artifact.content.slice(0, maxChars)}\n…`
      : artifact.content;
  return `${header}${body}`;
}

export function renderArtifactIndex(artifacts: UniversalArtifact[]): string {
  return artifacts
    .map(
      (a) =>
        `- [${a.type}] ${a.metadata.path} (${a.generator}, v${a.version})`,
    )
    .join("\n");
}
