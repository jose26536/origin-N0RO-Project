import { id, now, type NoroDataStore } from "./store";
import {
  campaignStatusAfterDraft,
  detectSenderConfig,
  sendWithConfiguredProvider,
  SENDER_CONFIGURATION_REQUIRED,
  type CampaignLifecycleStatus,
} from "./sender";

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
  status: CampaignLifecycleStatus;
  timezone: string;
  sendWindow: string;
  stopOnReply: true;
  senderConnected: boolean;
  steps: SequenceStep[];
  createdAt: string;
  scheduledAt: string | null;
  sentAt: string | null;
  failedAt: string | null;
  lastError: string | null;
  note: string;
};

export type InboxThread = {
  id: string;
  campaignId: string;
  companyName: string;
  from: string;
  snippet: string;
  at: string;
  demo?: boolean;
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
  "Cold email stays DRAFT/READY until a sender is connected. NORO does not invent sends, replies, or verified contacts.";

function campaignsKey(accountId: string) {
  return `gtm:campaigns:${accountId}`;
}

function pipelineKey(accountId: string) {
  return `gtm:pipeline:${accountId}`;
}

function inboxKey(accountId: string) {
  return `gtm:inbox:${accountId}`;
}

function eventsKey(accountId: string) {
  return `gtm:events:${accountId}`;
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

function hasEmailStep(steps: SequenceStep[]) {
  return steps.some((s) => s.type === "email" && s.subject.trim().length > 0);
}

function normalizeCampaign(row: CampaignRecord, senderConnected: boolean): CampaignRecord {
  const legacy = String(row.status ?? "DRAFT").toUpperCase();
  const mapped: CampaignLifecycleStatus =
    legacy === "READY" ||
    legacy === "SCHEDULED" ||
    legacy === "SENT" ||
    legacy === "FAILED" ||
    legacy === "REPLIED"
      ? (legacy as CampaignLifecycleStatus)
      : "DRAFT";
  const status =
    mapped === "SENT" || mapped === "FAILED" || mapped === "REPLIED" || mapped === "SCHEDULED"
      ? mapped
      : campaignStatusAfterDraft({
          listId: row.listId,
          hasEmailStep: hasEmailStep(row.steps ?? []),
          senderConnected,
        });
  return {
    ...row,
    status,
    senderConnected,
    stopOnReply: true,
    scheduledAt: row.scheduledAt ?? null,
    sentAt: row.sentAt ?? null,
    failedAt: row.failedAt ?? null,
    lastError: row.lastError ?? null,
    note: NOTE,
  };
}

export async function listCampaigns(store: NoroDataStore, accountId: string): Promise<CampaignRecord[]> {
  const row = await store.getIdempotentResponse(accountId, campaignsKey(accountId));
  const list = Array.isArray(row?.campaigns) ? (row.campaigns as CampaignRecord[]) : [];
  const senderConnected = detectSenderConfig().configured;
  return list.map((c) => normalizeCampaign(c, senderConnected));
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
  const senderConnected = detectSenderConfig().configured;
  const record: CampaignRecord = {
    id: id("camp"),
    accountId,
    name: input.name.slice(0, 80) || "Untitled campaign",
    listId: input.listId ?? null,
    status: campaignStatusAfterDraft({
      listId: input.listId ?? null,
      hasEmailStep: false,
      senderConnected,
    }),
    timezone: "Europe/London",
    sendWindow: "09:00–17:00",
    stopOnReply: true,
    senderConnected,
    steps: defaultSequence(),
    createdAt: now(),
    scheduledAt: null,
    sentAt: null,
    failedAt: null,
    lastError: null,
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
  const senderConnected = detectSenderConfig().configured;
  const merged = { ...campaigns[idx]!, ...patch };
  const next = normalizeCampaign(merged, senderConnected);
  campaigns[idx] = next;
  await saveCampaigns(store, accountId, campaigns);
  return next;
}

export async function scheduleCampaign(
  store: NoroDataStore,
  accountId: string,
  campaignId: string,
): Promise<
  | { ok: true; campaign: CampaignRecord }
  | { ok: false; code: typeof SENDER_CONFIGURATION_REQUIRED; campaign: CampaignRecord | null; error: string }
> {
  const campaigns = await listCampaigns(store, accountId);
  const idx = campaigns.findIndex((c) => c.id === campaignId);
  const campaign = idx >= 0 ? campaigns[idx]! : null;
  const sender = detectSenderConfig();
  if (!sender.configured) {
    return {
      ok: false,
      code: SENDER_CONFIGURATION_REQUIRED,
      campaign,
      error: "No sender is connected. Scheduling stays disabled.",
    };
  }
  if (!campaign) {
    return {
      ok: false,
      code: SENDER_CONFIGURATION_REQUIRED,
      campaign: null,
      error: "Campaign not found.",
    };
  }
  const next: CampaignRecord = {
    ...campaign,
    status: "SCHEDULED",
    scheduledAt: now(),
    senderConnected: true,
  };
  campaigns[idx] = next;
  await saveCampaigns(store, accountId, campaigns);
  return { ok: true, campaign: next };
}

export async function sendCampaign(
  store: NoroDataStore,
  accountId: string,
  campaignId: string,
  recipient?: { to?: string; subject?: string; body?: string },
): Promise<
  | { ok: true; campaign: CampaignRecord; messageId: string }
  | {
      ok: false;
      code: typeof SENDER_CONFIGURATION_REQUIRED;
      campaign: CampaignRecord | null;
      error: string;
    }
> {
  const campaigns = await listCampaigns(store, accountId);
  const idx = campaigns.findIndex((c) => c.id === campaignId);
  const campaign = idx >= 0 ? campaigns[idx]! : null;
  const firstEmail = campaign?.steps.find((s) => s.type === "email");
  const result = await sendWithConfiguredProvider({
    to: recipient?.to ?? "",
    subject: recipient?.subject ?? firstEmail?.subject ?? "",
    body: recipient?.body ?? firstEmail?.body ?? "",
  });
  if (!result.ok) {
    if (campaign) {
      campaigns[idx] = {
        ...campaign,
        lastError: result.error,
      };
      await saveCampaigns(store, accountId, campaigns);
    }
    return {
      ok: false,
      code: SENDER_CONFIGURATION_REQUIRED,
      campaign,
      error: result.error,
    };
  }
  const next: CampaignRecord = {
    ...campaign!,
    status: "SENT",
    sentAt: now(),
    senderConnected: true,
    lastError: null,
  };
  campaigns[idx] = next;
  await saveCampaigns(store, accountId, campaigns);
  const events = await listDeliveryEvents(store, accountId);
  events.unshift({
    id: id("evt"),
    campaignId,
    type: "sent",
    at: now(),
    messageId: result.messageId,
  });
  await store.putIdempotentResponse(accountId, eventsKey(accountId), { events });
  return { ok: true, campaign: next, messageId: result.messageId };
}

export async function listInbox(store: NoroDataStore, accountId: string): Promise<InboxThread[]> {
  const row = await store.getIdempotentResponse(accountId, inboxKey(accountId));
  return Array.isArray(row?.threads) ? (row.threads as InboxThread[]) : [];
}

export type DeliveryEvent = {
  id: string;
  campaignId: string;
  type: "sent" | "failed" | "replied";
  at: string;
  messageId?: string;
};

export async function listDeliveryEvents(store: NoroDataStore, accountId: string): Promise<DeliveryEvent[]> {
  const row = await store.getIdempotentResponse(accountId, eventsKey(accountId));
  return Array.isArray(row?.events) ? (row.events as DeliveryEvent[]) : [];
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
