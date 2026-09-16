import { youtubeCredentialPresent } from "./secrets";
import type { EvidenceKind } from "./types";

export type AcquisitionState =
  | "READY_FREE"
  | "READY_PAID"
  | "HUMAN_CREDENTIAL_REQUIRED"
  | "CONTRACT_REQUIRED"
  | "LEGAL_TERMS_UNVERIFIED"
  | "REDISTRIBUTION_BLOCKED"
  | "ECONOMICALLY_UNVIABLE"
  | "BLOCKED";

export type AcquisitionCandidate = {
  providerId: string;
  title: string;
  officialApiUrl: string;
  docsUrl: string;
  authMethod: "none" | "api_key" | "oauth" | "contract";
  envCredential?: string;
  pricing: string;
  freeQuota: string;
  rateLimits: string;
  storageAllowed: boolean | "unverified";
  redistributionAllowed: boolean | "unverified";
  attribution: string | null;
  cachePolicy: string;
  costPer1kCustomerRequests: { amountUsd: number; kind: EvidenceKind; note: string };
  notes: string[];
  integrateWhenReady?: boolean;
  forceClassification?: AcquisitionState;
};

export type AcquisitionReport = {
  providerId: string;
  title: string;
  officialApi: true;
  officialApiUrl: string;
  docsUrl: string;
  authMethod: AcquisitionCandidate["authMethod"];
  pricing: string;
  freeQuota: string;
  rateLimits: string;
  redistribution: string;
  storage: string;
  attribution: string | null;
  costPer1kCustomerRequests: AcquisitionCandidate["costPer1kCustomerRequests"];
  cachePolicy: string;
  classification: AcquisitionState;
  integrate: boolean;
  humanAction: string | null;
  evidence: string[];
};

function classify(candidate: AcquisitionCandidate, credentialPresent: boolean): AcquisitionState {
  if (candidate.forceClassification) return candidate.forceClassification;
  if (candidate.redistributionAllowed === false && !candidate.storageAllowed) {
    return "REDISTRIBUTION_BLOCKED";
  }
  if (candidate.redistributionAllowed === "unverified" || candidate.storageAllowed === "unverified") {
    return "LEGAL_TERMS_UNVERIFIED";
  }
  if (candidate.authMethod === "contract") return "CONTRACT_REQUIRED";
  if (candidate.authMethod === "oauth") return "HUMAN_CREDENTIAL_REQUIRED";
  if ((candidate.authMethod === "api_key" || candidate.envCredential) && !credentialPresent) {
    return "HUMAN_CREDENTIAL_REQUIRED";
  }
  if (candidate.costPer1kCustomerRequests.amountUsd > 5) return "ECONOMICALLY_UNVIABLE";
  if (candidate.pricing.toLowerCase().includes("paid") && !candidate.freeQuota) return "READY_PAID";
  return "READY_FREE";
}

export const ACQUISITION_CANDIDATES: AcquisitionCandidate[] = [
  {
    providerId: "youtube",
    title: "YouTube Data API v3",
    officialApiUrl: "https://www.googleapis.com/youtube/v3",
    docsUrl: "https://developers.google.com/youtube/v3/docs",
    authMethod: "api_key",
    envCredential: "YOUTUBE_API_KEY",
    pricing: "Free default quota. Quota increases via Google Cloud console — not a public SKU.",
    freeQuota:
      "100 search.list/day (1 unit/call) + 10,000 units/day other methods (docs updated 2026-09-15).",
    rateLimits: "Daily quota reset midnight PT. Invalid requests still cost ≥1 unit.",
    storageAllowed: true,
    redistributionAllowed: false,
    attribution: "Data from YouTube. YouTube Branding Guidelines.",
    cachePolicy:
      "Non-Authorized Data may be stored ≤30 days then delete or refresh (Developer Policies III.E.4.d). NORO TTLs are hours, not 30 days.",
    costPer1kCustomerRequests: {
      amountUsd: 0,
      kind: "FACT",
      note: "Within free quota, Google invoices $0. Store-first can keep search.list well below 100/day.",
    },
    notes: [
      "Do not scrape youtube.com.",
      "Do not reuse GEMINI_API_KEY.",
      "Customers never supply a Google key.",
    ],
    integrateWhenReady: true,
  },
  {
    providerId: "wikidata",
    title: "Wikidata",
    officialApiUrl: "https://www.wikidata.org/w/api.php",
    docsUrl: "https://www.wikidata.org/wiki/Wikidata:Data_access",
    authMethod: "none",
    pricing: "Free. User-Agent required.",
    freeQuota: "Fair-use; no billed quota.",
    rateLimits: "Respect User-Agent and retry on 429.",
    storageAllowed: true,
    redistributionAllowed: true,
    attribution: "Wikidata, CC0.",
    cachePolicy: "Reusable. NORO 24h TTL.",
    costPer1kCustomerRequests: {
      amountUsd: 0.02,
      kind: "ASSUMPTION",
      note: "Infra only; store-first reduces fetches.",
    },
    notes: ["CC0 public domain."],
    integrateWhenReady: true,
  },
  {
    providerId: "world-bank",
    title: "World Bank Open Data",
    officialApiUrl: "https://api.worldbank.org/v2",
    docsUrl: "https://datahelpdesk.worldbank.org/knowledgebase/articles/889392",
    authMethod: "none",
    pricing: "Free. CC BY 4.0.",
    freeQuota: "No billed quota.",
    rateLimits: "Standard HTTP. Cache aggressively — annual indicators.",
    storageAllowed: true,
    redistributionAllowed: true,
    attribution: "Source: World Bank Open Data. CC BY 4.0.",
    cachePolicy: "Reusable with attribution. NORO 24h TTL.",
    costPer1kCustomerRequests: {
      amountUsd: 0.02,
      kind: "ASSUMPTION",
      note: "Infra only.",
    },
    notes: ["Unmodified indicator values."],
    integrateWhenReady: true,
  },
  {
    providerId: "open-meteo",
    title: "Open-Meteo",
    officialApiUrl: "https://api.open-meteo.com/v1/forecast",
    docsUrl: "https://open-meteo.com/en/docs",
    authMethod: "contract",
    pricing: "Free host is non-commercial. Commercial requires a paid license.",
    freeQuota: "Non-commercial only on the public host.",
    rateLimits: "Published on the commercial plan after signup.",
    storageAllowed: "unverified",
    redistributionAllowed: "unverified",
    attribution: "Open-Meteo attribution required on their terms.",
    cachePolicy: "Do not cache as a commercial weather product until licensed.",
    costPer1kCustomerRequests: {
      amountUsd: 0,
      kind: "ASSUMPTION",
      note: "Unknown until commercial quote.",
    },
    notes: ["CONTRACT_REQUIRED for NORO commercial resale."],
  },
  {
    providerId: "brave_search",
    title: "Brave Search API",
    officialApiUrl: "https://api.search.brave.com/res/v1/web/search",
    docsUrl: "https://api.search.brave.com/app/documentation/web-search",
    authMethod: "api_key",
    envCredential: "BRAVE_SEARCH_API_KEY",
    pricing: "Paid Search API.",
    freeQuota: "Limited trial; not a redistribution license.",
    rateLimits: "Plan-based.",
    storageAllowed: false,
    redistributionAllowed: false,
    attribution: null,
    cachePolicy: "ToS forbids redistribute/resell of search results.",
    costPer1kCustomerRequests: {
      amountUsd: 3,
      kind: "ASSUMPTION",
      note: "Typical SERP APIs are ~$1–5/1k. Brave forbids resale.",
    },
    notes: ["REDISTRIBUTION_BLOCKED."],
  },
  {
    providerId: "reddit",
    title: "Reddit Data API",
    officialApiUrl: "https://oauth.reddit.com",
    docsUrl: "https://www.reddit.com/dev/api",
    authMethod: "oauth",
    pricing: "Paid after free-tier changes; commercial use may need a contract.",
    freeQuota: "OAuth app; not configured.",
    rateLimits: "OAuth buckets.",
    storageAllowed: "unverified",
    redistributionAllowed: "unverified",
    attribution: null,
    cachePolicy: "Explicitly deferred this loop.",
    costPer1kCustomerRequests: {
      amountUsd: 0,
      kind: "ASSUMPTION",
      note: "Not acquired.",
    },
    notes: ["Reddit is deferred. Do not scrape."],
    forceClassification: "BLOCKED",
  },
];

export function runAcquisition(
  providerId: string,
  env: NodeJS.ProcessEnv = process.env,
): AcquisitionReport {
  const candidate = ACQUISITION_CANDIDATES.find((c) => c.providerId === providerId);
  if (!candidate) {
    return {
      providerId,
      title: providerId,
      officialApi: true,
      officialApiUrl: "",
      docsUrl: "",
      authMethod: "none",
      pricing: "unknown",
      freeQuota: "unknown",
      rateLimits: "unknown",
      redistribution: "unverified",
      storage: "unverified",
      attribution: null,
      costPer1kCustomerRequests: {
        amountUsd: 0,
        kind: "ASSUMPTION",
        note: "Unknown provider",
      },
      cachePolicy: "Do not persist until licensed.",
      classification: "LEGAL_TERMS_UNVERIFIED",
      integrate: false,
      humanAction: "Provide official API documentation before integration.",
      evidence: ["Provider is not in the acquisition catalog."],
    };
  }

  const credentialPresent =
    candidate.providerId === "youtube"
      ? youtubeCredentialPresent(env)
      : candidate.envCredential
        ? Boolean(env[candidate.envCredential]?.trim())
        : candidate.authMethod === "none";

  const classification = classify(candidate, credentialPresent);
  const integrate =
    Boolean(candidate.integrateWhenReady) &&
    (classification === "READY_FREE" || classification === "READY_PAID" || classification === "HUMAN_CREDENTIAL_REQUIRED");

  let humanAction: string | null = null;
  if (classification === "HUMAN_CREDENTIAL_REQUIRED" && candidate.providerId === "youtube") {
    humanAction =
      "Google Cloud: enable YouTube Data API v3, create an API key restricted to that API, then `fly secrets set YOUTUBE_API_KEY=... --app n0ro` (YOUTUBE_DATA_API_KEY is also accepted). Do not reuse GEMINI_API_KEY. Do not paste the key into git, frontend, logs, or docs.";
  } else if (classification === "HUMAN_CREDENTIAL_REQUIRED") {
    humanAction = `Set ${candidate.envCredential ?? "the provider credential"} on the NORO host. Do not bypass signup, CAPTCHA, OAuth consent, or billing confirmation.`;
  } else if (classification === "CONTRACT_REQUIRED") {
    humanAction = `Sign the commercial ${candidate.title} contract, then provide the production credential.`;
  }

  return {
    providerId: candidate.providerId,
    title: candidate.title,
    officialApi: true,
    officialApiUrl: candidate.officialApiUrl,
    docsUrl: candidate.docsUrl,
    authMethod: candidate.authMethod,
    pricing: candidate.pricing,
    freeQuota: candidate.freeQuota,
    rateLimits: candidate.rateLimits,
    redistribution:
      candidate.redistributionAllowed === true
        ? "permitted"
        : candidate.redistributionAllowed === false
          ? "forbidden"
          : "unverified",
    storage:
      candidate.storageAllowed === true
        ? "ttl_or_reusable"
        : candidate.storageAllowed === false
          ? "forbidden"
          : "unverified",
    attribution: candidate.attribution,
    costPer1kCustomerRequests: candidate.costPer1kCustomerRequests,
    cachePolicy: candidate.cachePolicy,
    classification,
    integrate,
    humanAction,
    evidence: [
      `Official API: ${candidate.officialApiUrl}`,
      `Docs: ${candidate.docsUrl}`,
      ...candidate.notes,
    ],
  };
}

export function runAcquisitionCatalog(env: NodeJS.ProcessEnv = process.env): AcquisitionReport[] {
  return ACQUISITION_CANDIDATES.map((c) => runAcquisition(c.providerId, env));
}
