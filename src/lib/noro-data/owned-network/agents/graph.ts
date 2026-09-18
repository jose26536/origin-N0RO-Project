import type { KnowledgeStore } from "../../intelligence";
import type { CanonicalCompany } from "../types";
import { topicEntityId } from "../../intelligence";
import { licenseForProvider } from "../../licensing";

export function emitGraphEdges(knowledge: KnowledgeStore, company: CanonicalCompany) {
  const lic = licenseForProvider(company.sourceProvenance[0]?.sourceId ?? "noro-store");
  if (company.country) {
    const locId = `location:${company.country.toLowerCase()}`;
    knowledge.upsertEntity({
      id: locId,
      type: "country",
      canonicalKey: locId,
      displayName: company.country,
      source: company.sourceProvenance.map((p) => p.sourceId).join("+"),
      storagePolicy: lic.storagePolicy,
      attributes: { kind: "location", country: company.country },
    });
    knowledge.relate({
      fromId: company.id,
      toId: locId,
      kind: "OPERATES_IN",
      confidence: 0.9,
      method: "deterministic",
      reason: "Country observed on canonical company.",
      evidence: { country: company.country, sources: company.sourceProvenance.map((p) => p.sourceId) },
      modelVersion: null,
    });
  }
  for (const topic of company.topics ?? []) {
    const id = topicEntityId(topic.replace(/\s+/g, "-"));
    knowledge.upsertEntity({
      id,
      type: "topic",
      canonicalKey: id,
      displayName: topic,
      source: company.sourceProvenance.map((p) => p.sourceId).join("+"),
      storagePolicy: lic.storagePolicy,
      attributes: { kind: "topic" },
    });
    knowledge.relate({
      fromId: company.id,
      toId: id,
      kind: "ABOUT",
      confidence: company.classification?.confidence ?? 0.6,
      method: "deterministic",
      reason: "Classification topic from evidenced company attributes.",
      evidence: { topic, version: company.classification?.version, evidence: company.classification?.evidence },
      modelVersion: company.classification?.version ?? null,
    });
  }
  for (const product of company.products) {
    const id = `product:${company.id}:${product.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    knowledge.upsertEntity({
      id,
      type: "content",
      canonicalKey: id,
      displayName: product,
      source: company.sourceProvenance.map((p) => p.sourceId).join("+"),
      storagePolicy: lic.storagePolicy,
      attributes: { kind: "product" },
    });
    knowledge.relate({
      fromId: company.id,
      toId: id,
      kind: "OFFERS",
      confidence: 0.7,
      method: "deterministic",
      reason: "Product observed on a permitted source page.",
      evidence: { product },
      modelVersion: null,
    });
  }
}
