import type {
  ArtifactBusEntry,
  OrchestratorPackageId,
  PackageDefinition,
  SpecChangeSet,
} from "../types";

export function publishArtifact(input: {
  packageId: OrchestratorPackageId;
  kind: string;
  version: number;
  checksum: string;
  paths: string[];
  verified: boolean;
}): ArtifactBusEntry {
  return {
    id: crypto.randomUUID(),
    packageId: input.packageId,
    kind: input.kind,
    version: input.version,
    checksum: input.checksum,
    paths: input.paths,
    createdAt: new Date().toISOString(),
    verified: input.verified,
  };
}

export function latestArtifact(
  bus: ArtifactBusEntry[],
  packageId: OrchestratorPackageId,
): ArtifactBusEntry | null {
  const matches = bus
    .filter((a) => a.packageId === packageId)
    .sort((a, b) => b.version - a.version);
  return matches[0] ?? null;
}

/**
 * Decide which packages must rerun given spec changes and prior bus.
 * Unaffected packages with verified artifacts are skipped.
 */
export function selectPackagesToRun(input: {
  packages: PackageDefinition[];
  changeSet: SpecChangeSet;
  artifactBus: ArtifactBusEntry[];
  forceAll?: boolean;
}): {
  toRun: OrchestratorPackageId[];
  skipped: OrchestratorPackageId[];
} {
  if (input.forceAll || input.changeSet.previousChecksum === null) {
    return {
      toRun: input.packages.map((p) => p.id),
      skipped: [],
    };
  }

  const toRun: OrchestratorPackageId[] = [];
  const skipped: OrchestratorPackageId[] = [];
  const invalidated = new Set<OrchestratorPackageId>();

  const checksumChanged =
    input.changeSet.previousChecksum !== null &&
    input.changeSet.previousChecksum !== input.changeSet.currentChecksum;
  const hasMaterialChanges =
    input.changeSet.changed.length > 0 || checksumChanged;

  for (const pkg of input.packages) {
    const hit =
      (pkg.invalidatesOn.includes("any") && hasMaterialChanges) ||
      pkg.invalidatesOn.some(
        (k) =>
          k !== "any" &&
          (input.changeSet.changed as string[]).includes(k),
      );
    if (hit) invalidated.add(pkg.id);
  }

  // Cascade: if a dependency reruns, dependents must rerun
  let grew = true;
  while (grew) {
    grew = false;
    for (const pkg of input.packages) {
      if (invalidated.has(pkg.id)) continue;
      if (pkg.dependsOn.some((d) => invalidated.has(d))) {
        invalidated.add(pkg.id);
        grew = true;
      }
    }
  }

  for (const pkg of input.packages) {
    const artifact = latestArtifact(input.artifactBus, pkg.id);
    if (!invalidated.has(pkg.id) && artifact?.verified) {
      skipped.push(pkg.id);
    } else {
      toRun.push(pkg.id);
    }
  }

  return { toRun, skipped };
}
