#!/usr/bin/env node
/**
 * Production/local smoke: name + id lookup must return provenance.
 *   NORO_REGISTRY_DATABASE_URL=… node tools/noro-registry/migrate/smoke-search.mjs
 */
import pg from "pg";

function dsn() {
  const u = process.env.NORO_REGISTRY_DATABASE_URL || process.env.REGISTRY_DATABASE_URL;
  if (!u) throw new Error("Set NORO_REGISTRY_DATABASE_URL or REGISTRY_DATABASE_URL");
  return u;
}

async function main() {
  const client = new pg.Client({ connectionString: dsn() });
  await client.connect();
  const cases = [];
  try {
    const name = await client.query(
      `SELECT id, "legalName", "sourceCode", "licenceId", "snapshotDate", "sourceUrl"
       FROM "NoroRegistryCompany"
       WHERE "nameNormalised" LIKE '%MICROSOFT%' AND "licenceId" = ANY($1::text[])
       ORDER BY "nameNormalised" ASC LIMIT 3`,
      [["us-ny-open-ny", "us-sec-edgar-public"]],
    );
    cases.push({
      name: "search_microsoft",
      ok: name.rows.length > 0,
      returned: name.rows.length,
      sample: name.rows[0] ?? null,
    });

    if (name.rows[0]) {
      const one = await client.query(
        `SELECT id, "legalName", "licenceId", "snapshotDate" FROM "NoroRegistryCompany" WHERE id = $1`,
        [name.rows[0].id],
      );
      cases.push({ name: "get_by_id", ok: one.rows.length === 1, id: name.rows[0].id });
    }

    const sec = await client.query(
      `SELECT COUNT(*)::bigint AS c FROM "NoroRegistryCompany" WHERE "sourceCode"='us_sec'`,
    );
    const ny = await client.query(
      `SELECT COUNT(*)::bigint AS c FROM "NoroRegistryCompany" WHERE "sourceCode"='us_ny'`,
    );
    cases.push({
      name: "source_counts",
      ok: Number(ny.rows[0].c) > 0 && Number(sec.rows[0].c) > 0,
      ny: Number(ny.rows[0].c),
      sec: Number(sec.rows[0].c),
    });

    const ok = cases.every((c) => c.ok);
    console.log(JSON.stringify({ ok, at: new Date().toISOString(), cases }, null, 2));
    if (!ok) process.exit(1);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
