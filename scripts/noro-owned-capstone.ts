import { writeFileSync } from "node:fs";
import { createMemoryStore } from "../src/lib/noro-data/store";
import { handleIntelligence } from "../src/lib/noro-data/intelligence-http";
import { getKnowledgeStore } from "../src/lib/noro-data/intelligence";
import { runDataFactory } from "../src/lib/noro-data/owned-network/agents/factory";
import { askNoro } from "../src/lib/noro-data/owned-network/agents/ask";
import { getOwnedCorpus } from "../src/lib/noro-data/owned-network/corpus";
import { resetOrchestrator } from "../src/lib/noro-data/owned-network/agents/orchestrator";

async function main() {
  resetOrchestrator();
  const first = await runDataFactory({
    reset: true,
    secLimit: 200,
    openAlexPages: 1,
    openAlexPerPage: 50,
    domainEnrichment: 4,
    webMetadata: 3,
    secWebsiteLimit: 2,
  });
  const before = first.report.canonicalCompanies;
  const resume = await runDataFactory({
    reset: false,
    secLimit: 200,
    openAlexPages: 1,
    openAlexPerPage: 50,
    domainEnrichment: 0,
    webMetadata: 0,
    secWebsiteLimit: 0,
  });
  const apple = getOwnedCorpus().getCompany("company:own:sec:320193");
  const multi = getOwnedCorpus().listCompanies().find((c) => c.sourceCount >= 2);
  const id = apple?.id ?? multi?.id ?? first.sampleIds[0]!;
  const knowledge = getKnowledgeStore();
  const graphEntity = knowledge.getEntity(id);
  const store = createMemoryStore();
  const account = await store.createAccount("owned-capstone@example.com");
  const key = await store.issueKey(account.id, "capstone", ["*"]);
  const asked = await askNoro({
    sessionId: account.id,
    text: "Find public issuers in the United States",
    product: "intelligence",
  });
  const intel = await handleIntelligence({
    store,
    authorization: `Bearer ${key.plaintextOnce}`,
    method: "GET",
    resource: "companies",
    id,
    input: {},
  });
  const leads = await handleIntelligence({
    store,
    authorization: `Bearer ${key.plaintextOnce}`,
    method: "POST",
    resource: "ask",
    input: { q: "Find public issuers in the United States", product: "leads" },
  });
  const payload = {
    before,
    afterResume: resume.report.canonicalCompanies,
    resumeDidNotDuplicate: resume.report.canonicalCompanies === before,
    canonicalId: id,
    graphHasEntity: Boolean(graphEntity && graphEntity.id === id),
    apiStatus: intel.status,
    apiEntityId: (intel.body as { data?: { identity?: { id?: string } } }).data?.identity?.id ?? null,
    askId: asked.results.find((r) => r.id === id)?.id ?? asked.results[0]?.id ?? null,
    leadsAskStatus: leads.status,
    sameCanonicalId:
      Boolean(graphEntity && graphEntity.id === id) &&
      ((intel.body as { data?: { identity?: { id?: string } } }).data?.identity?.id === id ||
        asked.results.some((r) => r.id === id)),
    history: knowledge.history(id).length,
    changes: knowledge.changes.filter((c) => c.entityId === id).length,
    sample: apple
      ? { id: apple.id, name: apple.name, sources: apple.sourceProvenance.map((p) => p.sourceId) }
      : multi
        ? { id: multi.id, name: multi.name, sources: multi.sourceProvenance.map((p) => p.sourceId) }
        : null,
    firstReport: first.report,
    resumeReport: resume.report,
  };
  writeFileSync("/tmp/noro-owned-capstone.json", JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
