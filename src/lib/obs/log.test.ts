import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deliberateObservabilityProbe,
  logRequest,
  redactValue,
  withObsSink,
  type ObsLogLine,
} from "./log";

describe("A-G5 minimal observability", () => {
  it("emits request/action → error → log line for a deliberate probe", async () => {
    const lines: ObsLogLine[] = [];
    await withObsSink(
      (line) => {
        lines.push(line);
      },
      async () => {
        await assert.rejects(
          () => deliberateObservabilityProbe("req-ag5"),
          /deliberate observability probe/,
        );
      },
    );

    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.requestId, "req-ag5");
    assert.equal(lines[0]?.action, "obs.deliberate_error");
    assert.equal(lines[0]?.method, "PROBE");
    assert.equal(lines[0]?.path, "/obs/deliberate-error");
    assert.equal(lines[0]?.errorName, "Error");
    assert.equal(lines[0]?.errorMessage, "deliberate observability probe");
    assert.equal(typeof lines[0]?.durationMs, "number");
    assert.ok(!JSON.stringify(lines[0]).includes("password"));
  });

  it("redacts secrets in keys and error messages", () => {
    assert.equal(redactValue("password", "hunter2"), "[redacted]");
    assert.equal(redactValue("authorization", "Bearer abc"), "[redacted]");
    assert.equal(redactValue("startupName", "Acme"), "Acme");

    const line = logRequest({
      requestId: "r1",
      action: "test",
      error: new Error("token=sk_live_abc password=secret"),
    });
    assert.match(line.errorMessage ?? "", /\[redacted\]/);
    assert.doesNotMatch(line.errorMessage ?? "", /sk_live_abc/);
  });
});
