import { getKnowledgeStore } from "../intelligence";
import { licenseForProvider } from "../licensing";
import { nowIso, recordHash, slugName } from "./util";

export type PersonRecord = {
  id: string;
  companyId: string | null;
  name: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  sourceId: string;
  externalId: string;
  observedAt: string;
  confidence: number;
  contentHash: string;
  guessed: false;
  provenance: {
    sourceId: string;
    externalId: string;
    observedAt: string;
    contentHash: string;
  };
};

const g = globalThis as unknown as { __noroPeople?: Map<string, PersonRecord> };

function store() {
  if (!g.__noroPeople) g.__noroPeople = new Map();
  return g.__noroPeople;
}

export function resetPeopleStore() {
  g.__noroPeople = new Map();
}

export function listPeople(): PersonRecord[] {
  return [...store().values()];
}

export function peopleCounts() {
  const rows = listPeople();
  return {
    people: rows.length,
    contacts: rows.filter((p) => p.email || p.phone).length,
  };
}

export function persistPerson(input: {
  companyId?: string | null;
  name: string;
  title?: string | null;
  email?: string | null;
  phone?: string | null;
  sourceId: string;
  externalId: string;
}): PersonRecord | null {
  const name = input.name.trim();
  if (!name) return null;
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return null;
  const lic = licenseForProvider(input.sourceId);
  if (!lic.storagePermitted) return null;
  const observedAt = nowIso();
  const contentHash = recordHash({
    sourceId: input.sourceId,
    externalId: input.externalId,
    name,
    identifiers: { email: input.email ?? "", title: input.title ?? "" },
  });
  const id = `person:own:${input.sourceId}:${slugName(input.externalId || name)}`;
  const row: PersonRecord = {
    id,
    companyId: input.companyId ?? null,
    name,
    title: input.title ?? null,
    email: input.email ?? null,
    phone: input.phone ?? null,
    sourceId: input.sourceId,
    externalId: input.externalId,
    observedAt,
    confidence: input.email ? 0.9 : 0.7,
    contentHash,
    guessed: false,
    provenance: { sourceId: input.sourceId, externalId: input.externalId, observedAt, contentHash },
  };
  store().set(id, row);
  const knowledge = getKnowledgeStore();
  knowledge.upsertEntity({
    id,
    type: "person",
    canonicalKey: id,
    displayName: name,
    source: input.sourceId,
    storagePolicy: lic.storagePolicy,
    attributes: {
      title: row.title,
      email: row.email,
      phone: row.phone,
      companyId: row.companyId,
      guessed: false,
      provenance: row.provenance,
    },
  });
  return row;
}
