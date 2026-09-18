import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizePrismaDatabaseUrl, rewriteSupabaseDirectToPooler } from "./database-url";

describe("Supabase pooler rewrite", () => {
  it("rewrites IPv6-only db.<ref>.supabase.co:5432 to the eu-west-1 pooler", () => {
    const input = "postgresql://postgres:p%40ss@db.abcdefghijklmnop.supabase.co:5432/postgres";
    const out = rewriteSupabaseDirectToPooler(input);
    assert.match(out, /postgres\.abcdefghijklmnop:p%40ss@aws-0-eu-west-1\.pooler\.supabase\.com:6543\/postgres/);
    assert.equal(out.includes("db.abcdefghijklmnop.supabase.co"), false);
  });

  it("adds pgbouncer on normalize", () => {
    const out = normalizePrismaDatabaseUrl(
      "postgresql://postgres:secret@db.abcdefghijklmnop.supabase.co:5432/postgres",
    );
    assert.match(out, /pgbouncer=true/);
    assert.match(out, /connection_limit=1/);
  });

  it("leaves an existing pooler URL host in place", () => {
    const input =
      "postgresql://postgres.abcdefghijklmnop:secret@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true";
    const out = rewriteSupabaseDirectToPooler(input);
    assert.equal(out, input);
  });
});
