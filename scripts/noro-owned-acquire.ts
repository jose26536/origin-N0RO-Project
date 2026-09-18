import { writeFileSync } from "node:fs";
import { resetOrchestrator } from "../src/lib/noro-data/owned-network/agents/orchestrator.ts";
import { resetAiStats } from "../src/lib/noro-data/owned-network/agents/ai.ts";
import { runDataFactory } from "../src/lib/noro-data/owned-network/agents/factory.ts";
import { askNoro } from "../src/lib/noro-data/owned-network/agents/ask.ts";
import { getOwnedCorpus } from "../src/lib/noro-data/owned-network/corpus.ts";

async function main() {
  const gate = String(process.argv[2] ?? "B");
  resetOrchestrator();
  resetAiStats();
  const t0 = Date.now();
  const opts =
    gate === "D"
      ? {
          reset: true,
          secLimit: 12_000,
          openAlexPages: 5,
          openAlexPerPage: 200,
          domainEnrichment: 8,
          webMetadata: 4,
          secWebsiteLimit: 6,
        }
      : gate === "C"
        ? {
            reset: true,
            secLimit: 850,
            openAlexPages: 2,
            openAlexPerPage: 100,
            domainEnrichment: 8,
            webMetadata: 4,
            secWebsiteLimit: 6,
          }
        : {
            reset: true,
            secLimit: 80,
            openAlexPages: 1,
            openAlexPerPage: 50,
            domainEnrichment: 6,
            webMetadata: 4,
            secWebsiteLimit: 4,
          };
  const result = await runDataFactory(opts);
  const asked = await askNoro({
    sessionId: `capstone-${gate}`,
    text: "Find public issuers in the United States",
    product: "intelligence",
  });
  const refined = await askNoro({
    sessionId: `capstone-${gate}`,
    text: "Only those with a ticker",
    refine: true,
    product: "intelligence",
  });
  const institutions = await askNoro({
    sessionId: `capstone-${gate}-oa`,
    text: "Find research institutions with a website",
    product: "leads",
  });
  const multi = getOwnedCorpus()
    .listCompanies()
    .filter((c) => c.sourceCount >= 2)
    .slice(0, 5)
    .map((c) => ({
      id: c.id,
      name: c.name,
      domain: c.domain,
      sources: [...new Set(c.sourceProvenance.map((p) => p.sourceId))],
      class: c.companyClass,
      confidence: c.confidence,
    }));
  const sameId = asked.results[0]?.id ?? institutions.results[0]?.id ?? null;
  const payload = {
    gate,
    ms: Date.now() - t0,
    errors: result.errors,
    report: result.report,
    sampleIds: result.sampleIds,
    orchestrator: result.orchestrator,
    askPublicIssuers: {
      matched: asked.results.length,
      first: asked.results[0] ?? null,
      inventedRows: asked.inventedRows,
      canonicalId: asked.results[0]?.id ?? null,
    },
    askRefined: { matched: refined.results.length, tickerRequired: refined.interpreted.filters.tickerRequired },
    askInstitutions: { matched: institutions.results.length, first: institutions.results[0] ?? null },
    multiSourceSample: multi,
    sameCanonicalId: sameId,
  };
  writeFileSync(`/tmp/noro-owned-gate-${gate}.json`, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2).slice(0, 8000));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
