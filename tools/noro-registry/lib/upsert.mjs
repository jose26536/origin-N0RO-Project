/**
 * Idempotent upsert into NoroRegistryCompany on (jurisdiction, companyNumber).
 * Stable id is caller-supplied (us_ny:… / us_fl:… / us_sec:…).
 */
export async function upsertRegistryBatch(client, batch) {
  if (!batch.length) return 0;
  const cols = 21;
  const values = [];
  const params = [];
  let p = 1;
  for (const r of batch) {
    const ph = [];
    for (let i = 0; i < cols; i++) ph.push(`$${p++}`);
    values.push(`(${ph.join(",")},NOW(),NOW())`);
    params.push(
      r.id,
      r.jurisdiction,
      r.companyNumber,
      r.legalName,
      r.nameNormalised,
      r.status,
      r.companyType,
      r.incorporationDate,
      r.registeredAddress,
      r.facts,
      r.flags,
      r.inConservative,
      r.source,
      r.sourceUrl,
      r.licenceId,
      r.snapshotDate,
      r.datasetTags,
      r.country,
      r.sourceCode,
      r.sourceRecordId,
      r.recordStatus,
    );
  }
  await client.query(
    `INSERT INTO "NoroRegistryCompany" (
      "id","jurisdiction","companyNumber","legalName","nameNormalised","status","companyType",
      "incorporationDate","registeredAddress","facts","flags","inConservative","source","sourceUrl",
      "licenceId","snapshotDate","datasetTags","country","sourceCode","sourceRecordId","recordStatus","lastSeenAt","updatedAt"
    ) VALUES ${values.join(",")}
    ON CONFLICT ("jurisdiction","companyNumber") DO UPDATE SET
      "legalName"=EXCLUDED."legalName",
      "nameNormalised"=EXCLUDED."nameNormalised",
      "status"=EXCLUDED."status",
      "companyType"=EXCLUDED."companyType",
      "incorporationDate"=EXCLUDED."incorporationDate",
      "registeredAddress"=EXCLUDED."registeredAddress",
      "facts"=EXCLUDED."facts",
      "source"=EXCLUDED."source",
      "sourceUrl"=EXCLUDED."sourceUrl",
      "licenceId"=EXCLUDED."licenceId",
      "snapshotDate"=EXCLUDED."snapshotDate",
      "datasetTags"=EXCLUDED."datasetTags",
      "country"=EXCLUDED."country",
      "sourceCode"=EXCLUDED."sourceCode",
      "sourceRecordId"=EXCLUDED."sourceRecordId",
      "recordStatus"=EXCLUDED."recordStatus",
      "lastSeenAt"=NOW(),
      "updatedAt"=NOW()`,
    params,
  );
  return batch.length;
}

export function registryDatabaseUrl() {
  if (process.env.REGISTRY_DATABASE_URL) return process.env.REGISTRY_DATABASE_URL;
  if (process.env.REGISTRY_ALLOW_DATABASE_URL === "1" && process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  throw new Error(
    "Set REGISTRY_DATABASE_URL (scratch DB). Refusing DATABASE_URL unless REGISTRY_ALLOW_DATABASE_URL=1.",
  );
}
