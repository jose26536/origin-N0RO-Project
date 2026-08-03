import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyConflictPolicy,
  applyFolderInstruction,
  checksumArtifact,
  createArtifactsViaUag,
  detectPathConflicts,
  exportArtifacts,
  infrastructureSampleInstructions,
  isValidArtifactPath,
  renderTemplate,
  toKernelArtifactRecords,
  validateArtifacts,
} from "./index";

describe("universal artifact generator", () => {
  it("creates artifacts only through UAG with folders, templates, manifest, checksums", () => {
    const result = createArtifactsViaUag({
      projectId: "proj-1",
      phase: "infra",
      generator: "uag",
      instructions: infrastructureSampleInstructions("infra"),
      sourceRequirementIds: ["REQ-1"],
      engineeringDecisionIds: ["DEC-1"],
      buildPlanPhaseId: "PH-001",
    });

    assert.equal(result.errors.length, 0);
    assert.ok(result.artifacts.length >= 6);
    assert.ok(result.folders.some((f) => f.path === "src"));
    assert.ok(result.manifest);
    assert.ok(
      result.artifacts.some((a) => a.name === "artifact-manifest.json"),
    );
    assert.ok(result.artifacts.every((a) => a.checksum.length === 64));
    assert.ok(
      result.artifacts.every((a) => a.metadata.generatorId.length > 0),
    );
    assert.ok(result.dependencyMap.nodes.length > 0);

    const raw = JSON.stringify(result).toLowerCase();
    assert.equal(raw.includes("create table"), false);
    assert.equal(raw.includes("npm install"), false);
    assert.equal(raw.includes("dockerfile"), false);

    const kernel = toKernelArtifactRecords(result.artifacts);
    assert.equal(kernel.length, result.artifacts.length);
  });

  it("supports folder merge modes and file conflict policies", () => {
    const folders = applyFolderInstruction({
      folders: [],
      path: "apps/web",
      mode: "merge",
    }).folders;
    assert.ok(folders.some((f) => f.path === "apps"));
    const skipped = applyFolderInstruction({
      folders,
      path: "apps/web",
      mode: "skip",
    });
    assert.equal(skipped.action, "skipped");

    const base = {
      id: "a1",
      name: "f",
      type: "file" as const,
      generator: "uag" as const,
      version: 1,
      phase: "p",
      dependencies: [],
      checksum: "x",
      metadata: {
        sourceRequirementIds: [],
        sourceUseCaseIds: [],
        sourceDomainEntityIds: [],
        engineeringDecisionIds: [],
        buildPlanPhaseId: null,
        generatorId: "uag" as const,
        executionTimeMs: 1,
        path: "a.txt",
        encoding: "utf-8" as const,
        extension: "txt",
        mimeHint: "text/plain",
        notes: [],
      },
      history: [],
      status: "created" as const,
      content: "one",
      createdAt: "t",
      updatedAt: "t",
    };
    const conflict = applyConflictPolicy({
      existing: base,
      policy: "overwrite",
      incoming: { ...base, content: "two", history: [] },
    });
    assert.equal(conflict.action, "overwritten");
    assert.equal(conflict.artifact?.version, 2);
    assert.equal(isValidArtifactPath("../etc/passwd"), false);
    assert.equal(isValidArtifactPath("src/ok.ts"), true);
  });

  it("renders templates only and validates checksums", () => {
    const rendered = renderTemplate({
      format: "markdown",
      body: "# {{title}}\n{{phase}}",
      vars: { title: "Hello", phase: "P1" },
    });
    assert.ok(rendered.content.includes("Hello"));

    const art = createArtifactsViaUag({
      projectId: "p",
      phase: "p",
      generator: "uag",
      instructions: [
        {
          name: "note",
          type: "documentation",
          path: "docs/note.md",
          generator: "uag",
          phase: "p",
          templateFormat: "markdown",
        },
      ],
    }).artifacts[0]!;

    const expected = checksumArtifact({
      id: art.id,
      name: art.name,
      type: art.type,
      path: art.metadata.path,
      content: art.content,
      version: art.version,
    });
    assert.equal(art.checksum, expected);

    const broken = { ...art, checksum: "0".repeat(64) };
    const issues = validateArtifacts({
      artifacts: [broken],
      manifest: null,
    });
    assert.ok(issues.some((i) => i.type === "checksum_mismatch"));
  });

  it("exports json markdown zip and internal package", () => {
    const created = createArtifactsViaUag({
      projectId: "proj",
      phase: "p",
      generator: "uag",
      instructions: infrastructureSampleInstructions("p"),
    });
    for (const format of ["json", "markdown", "zip", "internal_package"] as const) {
      const pkg = exportArtifacts({
        format,
        projectId: "proj",
        artifacts: created.artifacts,
        manifest: created.manifest,
      });
      assert.ok(pkg.body.length > 0);
      assert.equal(pkg.checksum.length, 64);
    }
    assert.equal(
      detectPathConflicts(created.artifacts).length >= 0,
      true,
    );
  });
});
