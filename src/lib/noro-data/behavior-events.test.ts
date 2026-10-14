import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { anonymousId, makeBehaviorEvent, behaviorReport, appendBehavior, readBehavior, BEHAVIOR_EVENTS } from "./behavior-events";
const identity = { visitorId: anonymousId(), sessionId: anonymousId(), accountId: "acct_real" };
function event(name: string, time: string, extra: Record<string,unknown> = {}) { return makeBehaviorEvent({ event: name, path: "/verify", ...extra }, identity, new Date(time))!; }
test("event records strip credentials, forms, account spoofing, and URL query secrets", () => {
 const row = event("page_view", "2026-09-30T12:00:00Z", { path: "/auth/callback?code=secret#token", password: "secret-password", accountId: "spoof", email: "private@example.com", body: "private email body", utm_source: "linkedin", utm_medium: "email", utm_campaign: "launch_1", metadata: { action: "signin", password: "x", query: "private" } });
 assert.equal(row.path, "/auth/callback"); assert.equal(row.accountId, "acct_real"); assert.equal(row.utm_source, "linkedin"); assert.deepEqual(row.metadata, { action: "signin" });
 const encoded = JSON.stringify(row); for (const secret of ["secret", "spoof", "private", "password", "email body"]) assert.equal(encoded.includes(secret), false);
 assert.equal(event("page_view", "2026-09-30T12:00:00Z", { referrerHost: "www.linkedin.com" }).metadata.referrerHost, "www.linkedin.com");
 assert.equal(event("page_view", "2026-09-30T12:00:00Z", { referrerHost: "https://private.example/?token=secret" }).metadata.referrerHost, undefined);
 assert.equal(event("cta_click", "2026-09-30T12:00:00Z", { utm_source: "private@example.com", metadata: { action: "email-private" }}).utm_source, undefined);
 assert.equal(makeBehaviorEvent({ event: "arbitrary" }, identity), null);
 assert.notEqual(anonymousId("sensitive-token"), "sensitive-token"); assert.equal(anonymousId(identity.visitorId), identity.visitorId);
});
test("five-hour report has exact bounds, distinct cookie visitors, ordered sessions and named counters", () => {
 const start = new Date("2026-09-30T10:00:00Z"), end = new Date("2026-09-30T15:00:00Z");
 const rows = [event("cta_click", "2026-09-30T11:00:00Z"), event("page_view", "2026-09-30T10:00:00Z", { path: "/", utm_source: "linkedin" }), event("verify_run", "2026-09-30T12:00:00Z"), event("page_view", "2026-09-30T15:00:00Z"), event("page_view", "2026-09-30T09:59:59Z")];
 const report = behaviorReport(rows, start, end);
 assert.equal(report.VISITORS, 1); assert.equal(report.PAGE_VIEWS, 1); assert.equal(report.CTA_CLICKS, 1); assert.equal(report.VERIFY_RUNS, 1); assert.equal(report.CHECKOUT_COMPLETES, 0);
 assert.equal(report.SESSIONS[0].LANDING_PAGE, "/"); assert.equal(report.SESSIONS[0].SOURCE?.utm_source, "linkedin"); assert.equal(report.SESSIONS[0].LAST_EVENT?.event, "verify_run"); assert.deepEqual(report.SESSIONS[0].EVENT_SEQUENCE.map(e => e.event), ["page_view", "cta_click", "verify_run"]);
 const serverOnly = { ...event("checkout_complete", "2026-09-30T14:00:00Z"), visitorId: null, sessionId: null };
 assert.equal(behaviorReport([serverOnly], start, end).VISITORS, 0); assert.equal(behaviorReport([serverOnly], start, end).SESSIONS.length, 0);
});
test("append-only storage preserves concurrent batches across UTC midnight and deduplicates activation/completion", async () => {
 process.env.NORO_DATA_ROOT = await mkdtemp(path.join(os.tmpdir(), "noro-behavior-test-"));
 const rows = BEHAVIOR_EVENTS.map((name,i) => event(name, i % 2 ? "2026-09-30T00:00:01Z" : "2026-09-29T23:59:59Z"));
 await Promise.all(rows.map(row => appendBehavior([row])));
 await appendBehavior([event("activation", "2026-09-30T00:00:02Z"), event("checkout_complete", "2026-09-30T00:00:03Z")]);
 await appendBehavior([event("checkout_complete", "2026-10-31T00:00:03Z")]);
 assert.equal((await readBehavior(new Date("2026-10-30T19:00:00Z"), new Date("2026-10-31T01:00:00Z"))).length, 0);
 const stored = await readBehavior(new Date("2026-09-29T19:00:00Z"), new Date("2026-09-30T00:01:00Z"));
 assert.equal(stored.length, BEHAVIOR_EVENTS.length); assert.equal(stored.filter(e => e.event === "activation").length,1); assert.equal(stored.filter(e => e.event === "checkout_complete").length,1);
 const raw = await readFile(path.join(process.env.NORO_DATA_ROOT, "behavior", "2026-09-30.jsonl"), "utf8"); assert.equal(raw.includes("password"),false);
 delete process.env.NORO_DATA_ROOT;
});
