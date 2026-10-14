import { test } from "node:test";
import assert from "node:assert/strict";
import { billingOriginAllowed } from "./billing-origin";

test("billing accepts NORO HTTPS through Fly while rejecting foreign or missing origins", () => {
  const request = (origin?: string) => ({ headers: new Headers(origin ? { origin, host: "n0ro.com" } : { host: "n0ro.com" }), nextUrl: { origin: "http://0.0.0.0:8080", protocol: "http:" } });
  assert.equal(billingOriginAllowed(request("https://n0ro.com")), true);
  assert.equal(billingOriginAllowed(request("https://www.n0ro.com")), true);
  assert.equal(billingOriginAllowed(request("https://evil.example")), false);
  assert.equal(billingOriginAllowed(request()), false);
  assert.equal(billingOriginAllowed({ headers: new Headers({ origin: "http://127.0.0.1:3107", host: "127.0.0.1:3107" }), nextUrl: { origin: "http://localhost:3107", protocol: "http:" } }), true);
});
