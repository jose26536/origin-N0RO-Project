import { test } from "node:test";
import assert from "node:assert/strict";
import type { User } from "@supabase/supabase-js";
import { googleCustomerAccount } from "./oauth-account";
import { customerReturnPath } from "./oauth-return";
import { createMemoryStore } from "./store";

const googleUser = { id: "google-fixture", email: "Person@customer.com", email_confirmed_at: "2026-09-30T00:00:00Z", identities: [{ provider: "google" }] } as User;

test("verified Google email reuses the email/password customer on repeated sign-in", async () => {
  const store = createMemoryStore();
  const original = await store.createAccount("person@customer.com");
  assert.equal((await googleCustomerAccount(store, googleUser)).id, original.id);
  assert.equal((await googleCustomerAccount(store, googleUser)).id, original.id);
  assert.equal((await store.listAccounts()).length, 1);
});

test("Google account linking rejects unverified or non-Google identities", async () => {
  const store = createMemoryStore();
  for (const patch of [{ email: undefined }, { email_confirmed_at: undefined }, { identities: [{ provider: "email" }] }]) {
    await assert.rejects(googleCustomerAccount(store, { ...googleUser, ...patch } as User), /google_identity_unverified/);
  }
  assert.equal((await store.listAccounts()).length, 0);
});

test("auth keeps the product, query and hash while rejecting external redirects", () => {
  const path = "/data/billing?product=api#api";
  assert.equal(customerReturnPath(path), path);
  assert.equal(customerReturnPath("/verify?company=NORO"), "/verify?company=NORO");
  assert.equal(customerReturnPath("/data/marketplace"), "/data/marketplace");
  for (const path of ["https://evil.example", "//evil.example", "/\\evil.example", "/auth/google", "/data\nLocation: evil", "javascript:alert(1)"]) assert.equal(customerReturnPath(path), "/dashboard");
});

test("OAuth return prefers query next, then cookie, never marketing root", async () => {
  const { resolveOAuthReturnPath } = await import("./oauth-return");
  assert.equal(resolveOAuthReturnPath("/data/marketplace", "/data/api"), "/data/marketplace");
  assert.equal(resolveOAuthReturnPath(null, "/data/marketplace"), "/data/marketplace");
  assert.equal(resolveOAuthReturnPath("/", "/data/marketplace"), "/data/marketplace");
  assert.equal(resolveOAuthReturnPath(null, null), "/dashboard");
  assert.equal(resolveOAuthReturnPath("https://evil.example", null), "/dashboard");
});
