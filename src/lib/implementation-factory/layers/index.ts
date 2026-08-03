import type { EngineeringSessionPayload } from "@/lib/engineering";
import type { GeneratedFile } from "../types";
import { changeToken, fileId } from "../util";

/** Shared layer scaffolding from Engineering Brain architecture. */
export function generateLayerScaffold(
  engineering: EngineeringSessionPayload,
): GeneratedFile[] {
  const pattern =
    engineering.softwareArchitecture?.decision?.join(", ") ??
    "Approved architecture";
  const layers = [
    "application",
    "domain",
    "infrastructure",
    "presentation",
    "shared",
  ] as const;

  return layers.map((layer) => {
    const path = `implementation/src/layers/${layer}.ts`;
    return {
      id: fileId(path),
      path,
      language: "typescript" as const,
      moduleId: null,
      layer,
      kind: "architecture_layer",
      sourceIds: engineering.softwareArchitecture
        ? ["softwareArchitecture"]
        : ["engineering"],
      changeToken: changeToken([layer, pattern]),
      content: [
        `/** Architecture layer: ${layer} */`,
        `/** Pattern: ${pattern} */`,
        `/** Grounded in Engineering Brain — do not redesign. */`,
        `export const ${layer}LayerBoundary = {`,
        `  name: "${layer}",`,
        `  preserved: true,`,
        `} as const;`,
        ``,
      ].join("\n"),
    };
  });
}
