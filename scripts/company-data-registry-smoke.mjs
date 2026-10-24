#!/usr/bin/env node
/**
 * Local/private smoke against NORO_REGISTRY_DATABASE_URL.
 * Does not print connection strings or credentials.
 */
import { createPrismaRegistryRepository } from "../src/lib/noro-data/company-data/prisma-repository.ts";
import {
  assertRegistryDatabaseUrl,
  registryUrlRedactedSummary,
} from "../src/lib/noro-data/company-data/registry-url.ts";

const gate = assertRegistryDatabaseUrl(process.env.NORO_REGISTRY_DATABASE_URL);
if (!gate.ok) {
  console.error(JSON.stringify({ ok: false, reason: gate.reason }));
  process.exit(2);
}
console.log(JSON.stringify({ ok: true, target: registryUrlRedactedSummary(gate.url), network: gate.network }));

const repo = createPrismaRegistryRepository(gate.url);
const page = await repo.search({ q: "MICROSOFT", limit: 3, offset: 0 });
console.log(
  JSON.stringify({
    returned: page.returned,
    names: page.results.map((r) => r.legalName),
    contactsEmpty: page.results.every((r) => r.contacts.length === 0),
    licenceId: page.results[0]?.source.licenceId ?? null,
    snapshotDate: page.results[0]?.source.snapshotDate ?? null,
    sourceUrl: page.results[0]?.source.sourceUrl ?? null,
    fieldVerification: page.results[0]?.fieldVerification ?? null,
  }),
);
process.exit(page.returned > 0 ? 0 : 1);
