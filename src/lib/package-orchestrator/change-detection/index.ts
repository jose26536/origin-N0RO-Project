import type { ProjectAssemblyPayload } from "@/lib/project-assembly";
import type { SpecChangeSet } from "../types";

export function checksumProjectSpecification(
  spec: ProjectAssemblyPayload,
): string {
  const s = spec.specification;
  const material = JSON.stringify({
    v: spec.version,
    overview: s.overview,
    architecture: s.architecture,
    modules: s.modules.map((m) => ({
      id: m.id,
      name: m.name,
      layer: m.layer,
      deps: m.dependencies,
    })),
    roadmap: s.roadmap,
    folderStructure: s.folderStructure,
  });
  return simpleHash(material);
}

export function detectSpecChanges(input: {
  previousChecksum: string | null;
  previousSpec: ProjectAssemblyPayload | null;
  current: ProjectAssemblyPayload;
}): SpecChangeSet {
  const currentChecksum = checksumProjectSpecification(input.current);
  if (!input.previousSpec || !input.previousChecksum) {
    return {
      previousChecksum: null,
      currentChecksum,
      changed: [
        "modules",
        "architecture",
        "roadmap",
        "folderStructure",
        "overview",
      ],
    };
  }

  const prev = input.previousSpec.specification;
  const cur = input.current.specification;
  const changed: SpecChangeSet["changed"] = [];

  if (JSON.stringify(prev.overview) !== JSON.stringify(cur.overview)) {
    changed.push("overview");
  }
  if (
    JSON.stringify(prev.architecture) !== JSON.stringify(cur.architecture)
  ) {
    changed.push("architecture");
  }
  if (JSON.stringify(prev.modules) !== JSON.stringify(cur.modules)) {
    changed.push("modules");
  }
  if (JSON.stringify(prev.roadmap) !== JSON.stringify(cur.roadmap)) {
    changed.push("roadmap");
  }
  if (
    JSON.stringify(prev.folderStructure) !==
    JSON.stringify(cur.folderStructure)
  ) {
    changed.push("folderStructure");
  }

  return {
    previousChecksum: input.previousChecksum,
    currentChecksum,
    changed,
  };
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `spec_${(h >>> 0).toString(16)}`;
}
