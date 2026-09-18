import { id, now, type NoroDataStore } from "./store";

export type SequenceStep = {
  id: string;
  type: "email" | "wait";
  waitHours: number;
  subject: string;
  body: string;
};

export type CampaignRecord = {
  id: string;
  accountId: string;
  name: string;
  listId: string | null;
  status: "draft" | "paused";
  timezone: string;
  sendWindow: string;
  stopOnReply: true;
  senderConnected: false;
  steps: SequenceStep[];
  createdAt: string;
  note: string;
};

export type PipelineColumn = "discovered" | "enriched" | "contacted" | "replied" | "won";

export type PipelineCard = {
  id: string;
  companyId: string;
  name: string;
  column: PipelineColumn;
  demo?: boolean;
};

const NOTE =
  "Cold email stays draft until a sender is connected. NORO does not invent sends, replies, or verified contacts.";

function campaignsKey(accountId: string) {
  return `gtm:campaigns:${accountId}`;
}

function pipelineKey(accountId: string) {
  return `gtm:pipeline:${accountId}`;
}

export function defaultSequence(): SequenceStep[] {
  return [
    {
      id: id("step"),
      type: "email",
      waitHours: 0,
      subject: "",
      body: "",
    },
    { id: id("step"), type: "wait", waitHours: 48, subject: "", body: "" },
    { id: id("step"), type: "email", waitHours: 0, subject: "", body: "" },
  ];
}

/** Merge-variable draft only. Does not invent recipient facts, verification, or a send. */
export function aiAssistedSequenceDraft(companyHint?: string): SequenceStep[] {
  const hint = companyHint?.trim();
  const about = hint ? ` ${hint}` : " {{company}}";
  return [
    {
      id: id("step"),
      type: "email",
      waitHours: 0,
      subject: "Introduction · {{company}}",
      body: `Hi {{first_name}},\n\nI used NORO’s stored company graph for${about}. This draft only uses merge variables — it does not invent facts about you or your team.\n\nWould a short conversation be useful?`,
    },
    { id: id("step"), type: "wait", waitHours: 48, subject: "", body: "" },
    {
      id: id("step"),
      type: "email",
      waitHours: 0,
      subject: "Following up · {{company}}",
      body: "Hi {{first_name}},\n\nLooping back on {{company}}. Stop-on-reply is on. Nothing is sent until a sender is connected.",
    },
  ];
}

export async function listCampaigns(store: NoroDataStore, accountId: string): Promise<CampaignRecord[]> {
  const row = await store.getIdempotentResponse(accountId, campaignsKey(accountId));
  const list = Array.isArray(row?.campaigns) ? (row.campaigns as CampaignRecord[]) : [];
  return list;
}

export async function saveCampaigns(store: NoroDataStore, accountId: string, campaigns: CampaignRecord[]) {
  await store.putIdempotentResponse(accountId, campaignsKey(accountId), { campaigns });
}

export async function createCampaign(
  store: NoroDataStore,
  accountId: string,
  input: { name: string; listId?: string | null },
): Promise<CampaignRecord> {
  const campaigns = await listCampaigns(store, accountId);
  const record: CampaignRecord = {
    id: id("camp"),
    accountId,
    name: input.name.slice(0, 80) || "Untitled campaign",
    listId: input.listId ?? null,
    status: "draft",
    timezone: "Europe/London",
    sendWindow: "09:00–17:00",
    stopOnReply: true,
    senderConnected: false,
    steps: defaultSequence(),
    createdAt: now(),
    note: NOTE,
  };
  campaigns.unshift(record);
  await saveCampaigns(store, accountId, campaigns);
  return record;
}

export async function updateCampaign(
  store: NoroDataStore,
  accountId: string,
  campaignId: string,
  patch: Partial<Pick<CampaignRecord, "name" | "listId" | "steps" | "timezone" | "sendWindow">>,
): Promise<CampaignRecord | null> {
  const campaigns = await listCampaigns(store, accountId);
  const idx = campaigns.findIndex((c) => c.id === campaignId);
  if (idx < 0) return null;
  const next = { ...campaigns[idx]!, ...patch, senderConnected: false as const, status: "draft" as const, note: NOTE };
  campaigns[idx] = next;
  await saveCampaigns(store, accountId, campaigns);
  return next;
}

export async function listPipeline(store: NoroDataStore, accountId: string): Promise<PipelineCard[]> {
  const row = await store.getIdempotentResponse(accountId, pipelineKey(accountId));
  return Array.isArray(row?.cards) ? (row.cards as PipelineCard[]) : [];
}

export async function upsertPipelineCard(store: NoroDataStore, accountId: string, card: PipelineCard) {
  const cards = await listPipeline(store, accountId);
  const idx = cards.findIndex((c) => c.id === card.id);
  if (idx >= 0) cards[idx] = card;
  else cards.push(card);
  await store.putIdempotentResponse(accountId, pipelineKey(accountId), { cards });
}

export const PIPELINE_COLUMNS: Array<{ id: PipelineColumn; label: string }> = [
  { id: "discovered", label: "Discovered" },
  { id: "enriched", label: "Enriched" },
  { id: "contacted", label: "Contacted" },
  { id: "replied", label: "Replied" },
  { id: "won", label: "Won" },
];
