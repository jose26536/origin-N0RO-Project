import { writeFileSync } from "node:fs";
import { resetOrchestrator } from "../src/lib/noro-data/owned-network/agents/orchestrator";
import { resetAiStats } from "../src/lib/noro-data/owned-network/agents/ai";
import { runDataFactory } from "../src/lib/noro-data/owned-network/agents/factory";
import { getOwnedCorpus } from "../src/lib/noro-data/owned-network/corpus";
import { flushKnowledge } from "../src/lib/noro-data/intelligence-persist";
import { flushOwnedCorpus } from "../src/lib/noro-data/owned-network/persist";

async function main() {
  const production = process.argv.includes("--production");
  resetOrchestrator();
  resetAiStats();
  const before = getOwnedCorpus().report();
  const result = await runDataFactory({
    reset: false,
    secLimit: production ? 12_000 : 80,
    openAlexPages: production ? 12 : 1,
    openAlexPerPage: production ? 200 : 50,
    domainEnrichment: production ? 40 : 6,
    webMetadata: production ? 12 : 3,
    secWebsiteLimit: production ? 120 : 6,
    privateCompanies: production ? 30 : 8,
  });
  const after = result.report;
  let flushed = 0;
  if (production && !process.env.NODE_TEST_CONTEXT) {
    try {
      const { prisma } = await import("../src/lib/db");
      await flushKnowledge(prisma);
      flushed = await flushOwnedCorpus(prisma);
    } catch (error) {
      console.error("flush_failed", error instanceof Error ? error.message : error);
    }
  }
  const payload = {
    production,
    before: {
      canonicalCompanies: before.canonicalCompanies,
      domains: before.domains,
      domainCoverage: before.domainCoverage,
      multiSourceCompanies: before.multiSourceCompanies,
      averageConfidence: before.averageConfidence,
    },
    after: {
      rawRecords: after.rawRecords,
      canonicalCompanies: after.canonicalCompanies,
      publicCompanies: after.publicCompanies,
      privateCompanies: after.privateCompanies,
      researchInstitutions: after.researchInstitutions,
      domains: after.domains,
      domainCoverage: after.domainCoverage,
      multiSourceCompanies: after.multiSourceCompanies,
      multiSourceRate: after.multiSourceMatchRate,
      averageSourceCount: after.averageSourceCount,
      averageConfidence: after.averageConfidence,
      freshness: after.freshness,
      conflictRate: after.conflictRate,
      unresolvedRate: after.unresolvedRate,
      people: after.people,
      contacts: after.contacts,
      historicalSnapshots: after.historicalSnapshots,
      changeEvents: after.changeEvents,
      derivedSignals: after.signals,
    },
    flushed,
    errors: result.errors,
    sampleIds: result.sampleIds,
  };
  writeFileSync("/tmp/noro-owned-quality.json", JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2).slice(0, 8000));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
