import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLiveOsOverview } from "./build-live-os";
import { filterLiveSearch } from "./search";

describe("buildLiveOsOverview", () => {
  it("derives lifecycle and next action from real session statuses only", () => {
    const live = buildLiveOsOverview({
      projectId: "p1",
      startupName: "Acme",
      projectStatus: "blueprint_ready",
      nowMs: Date.parse("2026-07-30T12:00:00.000Z"),
      sessions: {
        requirements: { status: "approved", version: 1 },
        domain: { status: "draft", version: 1 },
        engineering: null,
        aiFactory: null,
        implementation: null,
        production: null,
        controlCenter: null,
        executionOs: null,
        knowledgeGraph: null,
      },
      controlCenter: null,
      executionOs: null,
      aiFactory: null,
      production: null,
      knowledge: null,
    });

    assert.equal(live.lifecycle.find((s) => s.id === "blueprint")?.done, true);
    assert.equal(
      live.lifecycle.find((s) => s.id === "requirements")?.done,
      true,
    );
    assert.equal(live.lifecycle.find((s) => s.id === "domain")?.done, false);
    assert.equal(live.lifecycle.find((s) => s.id === "domain")?.active, true);
    assert.match(live.nextAction, /Domain/);
    assert.deepEqual(live.activity, []);
    assert.deepEqual(live.notifications, []);
    assert.equal(live.workersOnline, 0);
  });

  it("merges bus messages into conversations and activity without inventing events", () => {
    const live = buildLiveOsOverview({
      projectId: "p1",
      startupName: "Acme",
      projectStatus: "blueprint_ready",
      sessions: {
        requirements: { status: "approved", version: 1 },
        domain: { status: "approved", version: 1 },
        engineering: { status: "approved", version: 1 },
        aiFactory: { status: "running", version: 2 },
        implementation: null,
        production: null,
        controlCenter: { status: "running", version: 1 },
        executionOs: { status: "running", version: 1 },
        knowledgeGraph: null,
      },
      controlCenter: {
        blockingIssues: [],
        snapshot: {
          mvp: { answer: "Unblock QA review", blockers: [] },
          recovery: {
            nextAction: "Resume cursor sprint",
            lastSprintName: "Sprint 2",
            remainingTaskIds: ["t1"],
          },
        },
        history: [],
      },
      executionOs: {
        blockingIssues: [],
        snapshot: {
          workers: [
            {
              id: "cursor",
              name: "Cursor",
              state: "running",
              currentTask: "Implement auth",
              responsibility: "Implementation",
              waitingOn: null,
              canActAutonomously: true,
              lastMessageAt: "2026-07-30T11:55:00.000Z",
            },
          ],
          bus: [
            {
              id: "m1",
              from: "cursor",
              to: "claude",
              type: "Review Request",
              payload: "Please review auth module",
              sprintName: "Sprint 2",
              searchableText: "cursor claude review auth",
              at: "2026-07-30T11:56:00.000Z",
            },
          ],
          timeline: [
            {
              id: "t1",
              at: "2026-07-30T11:50:00.000Z",
              actor: "cursor",
              action: "Started file",
              detail: "auth.ts",
            },
          ],
          recovery: { active: null, engineStatus: "idle" },
        },
        history: [],
      },
      aiFactory: null,
      production: null,
      knowledge: null,
      nowMs: Date.parse("2026-07-30T12:00:00.000Z"),
    });

    assert.equal(live.workers.length, 1);
    assert.equal(live.workers[0]?.currentTask, "Implement auth");
    assert.equal(live.conversations.length, 1);
    assert.equal(
      live.activity.some((a) => a.title.includes("Review Request")),
      true,
    );
    assert.equal(live.nextAction, "Resume cursor sprint");
    assert.equal(live.currentSprint, "Sprint 2");
    assert.ok(live.notifications.length > 0);
  });
});

describe("filterLiveSearch", () => {
  it("filters by label and kind from the index only", () => {
    const hits = filterLiveSearch(
      [
        {
          id: "1",
          kind: "worker",
          label: "Cursor",
          snippet: "running",
          hrefMode: "execution_os",
        },
        {
          id: "2",
          kind: "requirement",
          label: "User login",
          snippet: "Requirement",
          hrefMode: "requirements",
        },
      ],
      "cursor",
    );
    assert.equal(hits.length, 1);
    assert.equal(hits[0]?.label, "Cursor");
  });
});
