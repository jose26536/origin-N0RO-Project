#!/usr/bin/env node
/**
 * Reconcile registry row counts / duplicate keys / size.
 *   REGISTRY_DATABASE_URL=… node tools/noro-registry/migrate/reconcile.mjs
 */
import pg from "pg";
import { registryDatabaseUrl } from "../lib/upsert.mjs";

async function main() {
  const url = registryDatabaseUrl();
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const size = await client.query(
      "SELECT pg_size_pretty(pg_database_size(current_database())) AS size_pretty, pg_database_size(current_database())::bigint AS size_bytes",
    );
    const total = await client.query('SELECT COUNT(*)::bigint AS c FROM "NoroRegistryCompany"');
    const by = await client.query(`
      SELECT "sourceCode", jurisdiction, "licenceId", COUNT(*)::bigint AS c,
             MIN("snapshotDate") AS min_snap, MAX("snapshotDate") AS max_snap
      FROM "NoroRegistryCompany"
      GROUP BY 1,2,3 ORDER BY c DESC`);
    const dups = await client.query(`
      SELECT COUNT(*)::bigint AS c FROM (
        SELECT jurisdiction, "companyNumber" FROM "NoroRegistryCompany"
        GROUP BY 1,2 HAVING COUNT(*) > 1
      ) x`);
    const report = {
      ok: true,
      at: new Date().toISOString(),
      size_pretty: size.rows[0].size_pretty,
      size_bytes: Number(size.rows[0].size_bytes),
      total: Number(total.rows[0].c),
      duplicate_keys: Number(dups.rows[0].c),
      by_source: by.rows.map((r) => ({
        sourceCode: r.sourceCode,
        jurisdiction: r.jurisdiction,
        licenceId: r.licenceId,
        count: Number(r.c),
        min_snap: r.min_snap,
        max_snap: r.max_snap,
      })),
      claims: {
        is_full_national_8_1m: Number(total.rows[0].c) >= 8_000_000,
        florida_present: by.rows.some((r) => r.sourceCode === "us_fl" && Number(r.c) > 0),
        note: "Do not claim national 8.1M live until production search returns that count with FL cleared.",
      },
    };
    console.log(JSON.stringify(report, null, 2));
    if (report.duplicate_keys > 0) process.exitCode = 2;
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: String(e.message || e) }));
  process.exit(1);
});
