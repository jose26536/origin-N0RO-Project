import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLIENT_PROJECT_STORAGE_KEY,
  decideClientProjectPointer,
} from "./client-project-pointer";

describe("A-G7 Prisma vs localStorage precedence", () => {
  it("treats missing pointer as welcome and does not clear storage", () => {
    const d = decideClientProjectPointer(null, { id: "p1", status: "draft" });
    assert.deepEqual(d, { action: "welcome", clearStorage: false });
  });

  it("clears a stale n0ro_project_id when Prisma has no accessible row", () => {
    const d = decideClientProjectPointer("stale_proj_abc", null);
    assert.equal(CLIENT_PROJECT_STORAGE_KEY, "n0ro_project_id");
    assert.deepEqual(d, { action: "clear-stale", clearStorage: true });
  });

  it("hydrates when Prisma returns the stored project", () => {
    const d = decideClientProjectPointer("p1", {
      id: "p1",
      status: "building",
    });
    assert.deepEqual(d, {
      action: "hydrate",
      clearStorage: false,
      projectId: "p1",
      status: "building",
    });
  });
});
