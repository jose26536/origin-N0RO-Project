import { test } from "node:test";
import assert from "node:assert/strict";
import { publicAuthValue, getSupabaseUrl, getSupabaseAnonKey } from "./env";

test("server auth uses runtime configuration even when browser build literals were empty or stale", () => {
  const old = process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
    assert.equal(publicAuthValue("NEXT_PUBLIC_SUPABASE_URL", ""), "https://fixture.supabase.co");
    assert.equal(publicAuthValue("NEXT_PUBLIC_SUPABASE_URL", "https://stale.invalid"), "https://fixture.supabase.co");
    assert.equal(getSupabaseUrl(), "https://fixture.supabase.co");
  } finally { if (old === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = old; }
});

test("missing runtime auth configuration fails closed; publishable fallback is explicit", () => {
  const names = ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] as const;
  const before = names.map(name => process.env[name]);
  try {
    for (const name of names) delete process.env[name];
    assert.throws(() => getSupabaseAnonKey(), /Missing NEXT_PUBLIC_SUPABASE_ANON_KEY/);
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-public-key";
    assert.equal(getSupabaseAnonKey(), "fixture-public-key");
  } finally { names.forEach((name, i) => { if (before[i] === undefined) delete process.env[name]; else process.env[name] = before[i]; }); }
});
