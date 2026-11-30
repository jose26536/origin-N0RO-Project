import { flattenGleifRecord, isLegalFormCompletion, normalizeName, type GleifFlat } from "../v4/acquire/gleif/extract";
import { GleifListSchema, GleifOneSchema, GleifRecordSchema } from "../v4/acquire/gleif/schema";
import { isValidLei, normalizeLei } from "../v4/acquire/gleif/lei";
import { scoreCandidate } from "./score";
import { getCachedVerify, setCachedVerify, verifyCacheKey } from "./cache";
import type { FieldStatus, UkCompanyCandidate, VerifiedField, VerifiedProfile, VerifyCandidate } from "./types";
import { sharedCompanyId } from "../company-record/id";
import { liveCompaniesHouseClient, type CompaniesHouseSearch } from "../company-record/companies-house-live";
import {
  lookupRegistryForVerify,
  type RegistryVerifyCandidate,
} from "../company-data/verify-bridge";
import { loadSavedCompanyForVerify, toSavedCompanyHit, type SavedCompanyHit } from "../company-record/load";
import {
  COMPANIES_HOUSE_ATTRIBUTION,
  COMPANIES_HOUSE_SOURCE,
  companiesHouseCompanyId,
  createMemoryCompaniesHouseStore,
  lookupCompaniesHouse,
  ukCompanyNumber,
  type CompaniesHouseProfile,
  type CompaniesHouseReader,
  type CompaniesHouseStore,
} from "../company-record/companies-house";
import {
  checkFromProfile,
  openRegistryVerifyCheckStore,
  saveVerifyCheckWithRetry,
  viewOf,
  type StoredVerifyCheck,
  type StoredVerifyView,
  type VerifyCheckStore,
} from "../company-record/verify-check";

const GLEIF_SOURCE = "GLEIF";
const GLEIF_BASE = "https://api.gleif.org/api/v1";
const SEC_SOURCE = "SEC EDGAR";

export type VerifyTransport = (url: string, init?: RequestInit) => Promise<Response>;

function nowIso() {
  return new Date().toISOString();
}

function field<T>(
  value: T,
  status: FieldStatus,
  source: string,
  sourceUrl: string | null,
  retrievedAt: string,
  note?: string,
): VerifiedField<T> {
  return { value, status, source, sourceUrl, retrievedAt, note };
}

function gleifRecordUrl(lei: string) {
  return `https://search.gleif.org/#/record/${encodeURIComponent(lei)}`;
}

function toCandidate(flat: GleifFlat, queryName?: string): VerifyCandidate {
  const features = scoreCandidate(flat, { name: queryName });
  return {
    lei: flat.lei,
    legalName: flat.name,
    jurisdiction: flat.jurisdiction,
    entityStatus: flat.entityStatus,
    score: features.score,
  };
}

function parseList(data: unknown): GleifFlat[] {
  const parsed = GleifListSchema.safeParse(data);
  if (!parsed.success) return [];
  return (parsed.data.data ?? [])
    .map((row) => {
      const rec = GleifRecordSchema.safeParse(row);
      if (!rec.success) return null;
      return flattenGleifRecord(rec.data);
    })
    .filter((row): row is GleifFlat => Boolean(row));
}

async function gleifGet(
  path: string,
  query: Record<string, string> | undefined,
  fetchImpl: VerifyTransport,
  ua: string,
): Promise<{ ok: boolean; status: number; json: unknown }> {
  const url = new URL(`${GLEIF_BASE}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  }
  const res = await fetchImpl(url.toString(), {
    method: "GET",
    headers: {
      accept: "application/vnd.api+json",
      "user-agent": ua,
    },
    signal: AbortSignal.timeout(12_000),
    redirect: "error",
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

function profileFromFlat(
  query: string,
  matchedBy: VerifiedProfile["matchedBy"],
  flat: GleifFlat,
  retrievedAt: string,
  extras?: { secCik?: string | null; secTicker?: string | null; secNote?: string },
): VerifiedProfile {
  const srcUrl = gleifRecordUrl(flat.lei);
  const official: FieldStatus = "OFFICIAL_SOURCE";
  const parentStatus: FieldStatus = flat.parentLei ? "OFFICIAL_SOURCE" : "REPORTED_NOT_PROVEN";
  const ultimateStatus: FieldStatus = flat.ultimateParentLei ? "OFFICIAL_SOURCE" : "REPORTED_NOT_PROVEN";
  const parentNote = flat.parentLei
    ? undefined
    : "Parent LEI not reported in GLEIF for this record — absence is not proof of no parent.";
  const ultimateNote = flat.ultimateParentLei
    ? undefined
    : "Ultimate parent not reported in GLEIF — treat as reported gap, not proven independence.";

  const secCik = extras?.secCik ?? null;
  const secTicker = extras?.secTicker ?? null;
  const secStatus: FieldStatus = secCik ? "SINGLE_SOURCE" : "NOT_FOUND";

  return {
    query,
    matchedBy,
    verificationStatus: official,
    retrievedAt,
    fields: {
      legalName: field(flat.name, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      lei: field(flat.lei, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      entityStatus: field(flat.entityStatus, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      registrationStatus: field(flat.registrationStatus, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      jurisdiction: field(flat.jurisdiction, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      registeredAddress: field(flat.legalAddress, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      headquartersAddress: field(flat.hqAddress, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      registrationAuthority: field(flat.registrationAuthority, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      registrationNumber: field(flat.companyNumber, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      legalForm: field(flat.legalForm, official, GLEIF_SOURCE, srcUrl, retrievedAt),
      parentLei: field(flat.parentLei, parentStatus, GLEIF_SOURCE, srcUrl, retrievedAt, parentNote),
      ultimateParentLei: field(
        flat.ultimateParentLei,
        ultimateStatus,
        GLEIF_SOURCE,
        srcUrl,
        retrievedAt,
        ultimateNote,
      ),
      secCik: field(
        secCik,
        secStatus,
        SEC_SOURCE,
        secCik ? `https://www.sec.gov/edgar/browse/?CIK=${secCik}` : null,
        retrievedAt,
        extras?.secNote,
      ),
      secTicker: field(
        secTicker,
        secStatus,
        SEC_SOURCE,
        secCik ? `https://www.sec.gov/edgar/browse/?CIK=${secCik}` : null,
        retrievedAt,
        extras?.secNote,
      ),
    },
    sourcesUsed: secCik ? [GLEIF_SOURCE, SEC_SOURCE] : [GLEIF_SOURCE],
    disclaimer:
      "Facts below come from official/open registries (primarily GLEIF). Parent links marked REPORTED_NOT_PROVEN mean GLEIF did not report a parent — NORO does not invent one.",
    companyId: sharedCompanyId({ lei: flat.lei }),
  };
}

/** Companies House status words ("active", "voluntary-arrangement") as readable labels. */
function ukStatusLabel(status: string): string {
  const words = status.replace(/[-_]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
}

/** A Verify profile built from the official UK register, for companies with no GLEIF record. */
export function profileFromCompaniesHouse(
  ch: CompaniesHouseProfile,
  query: string,
  matchedBy: VerifiedProfile["matchedBy"],
  leiNote: string,
): VerifiedProfile {
  const t = ch.retrievedAt;
  const src = ch.sourceUrl;
  const official: FieldStatus = "OFFICIAL_SOURCE";
  const known = (value: string | null): FieldStatus => (value ? official : "NOT_FOUND");
  const noParent = "No LEI, so GLEIF has no parent data. UK ownership (PSC) data is not shown in this version.";
  const secNote = "SEC EDGAR covers US-registered filers. Not checked for a UK company.";
  return {
    query,
    matchedBy,
    verificationStatus: official,
    retrievedAt: t,
    fields: {
      legalName: field(ch.legalName, official, COMPANIES_HOUSE_SOURCE, src, t),
      lei: field(null, "NOT_FOUND", GLEIF_SOURCE, null, t, leiNote),
      entityStatus: field(ukStatusLabel(ch.status), official, COMPANIES_HOUSE_SOURCE, src, t),
      registrationStatus: field(
        ch.incorporatedOn ? `Incorporated ${ch.incorporatedOn}` : null,
        known(ch.incorporatedOn),
        COMPANIES_HOUSE_SOURCE,
        src,
        t,
      ),
      jurisdiction: field("GB", official, COMPANIES_HOUSE_SOURCE, src, t),
      registeredAddress: field(ch.registeredAddress, known(ch.registeredAddress), COMPANIES_HOUSE_SOURCE, src, t),
      headquartersAddress: field(null, "NOT_FOUND", COMPANIES_HOUSE_SOURCE, null, t, "Companies House records the registered office only."),
      registrationAuthority: field("Companies House", official, COMPANIES_HOUSE_SOURCE, src, t),
      registrationNumber: field(ch.companyNumber, official, COMPANIES_HOUSE_SOURCE, src, t),
      legalForm: field(ch.companyType, known(ch.companyType), COMPANIES_HOUSE_SOURCE, src, t),
      parentLei: field(null, "REPORTED_NOT_PROVEN", GLEIF_SOURCE, null, t, noParent),
      ultimateParentLei: field(null, "REPORTED_NOT_PROVEN", GLEIF_SOURCE, null, t, noParent),
      secCik: field(null, "NOT_FOUND", SEC_SOURCE, null, t, secNote),
      secTicker: field(null, "NOT_FOUND", SEC_SOURCE, null, t, secNote),
    },
    sourcesUsed: [COMPANIES_HOUSE_SOURCE],
    disclaimer:
      "Facts below come from the official UK register (Companies House). This company has no GLEIF record, so parent links are not available.",
    companyId: ch.companyId,
    attribution: COMPANIES_HOUSE_ATTRIBUTION,
  };
}

function namesAgree(a: string, b: string): boolean {
  return normalizeName(a) === normalizeName(b) || isLegalFormCompletion(a, b) || isLegalFormCompletion(b, a);
}

/**
 * For a GLEIF entity registered in Great Britain, read the same company from Companies House
 * and mark each compared field as cross-verified or conflicting. Never changes a value.
 */
async function crossCheckWithCompaniesHouse(
  profile: VerifiedProfile,
  flat: GleifFlat,
  read: CompaniesHouseReader | undefined,
  store: CompaniesHouseStore,
  retrievedAt: string,
): Promise<VerifiedProfile> {
  if (!read) return profile;
  const where = `${flat.jurisdiction ?? ""} ${flat.country ?? ""}`.toUpperCase();
  if (!/\bGB\b|^GB-|\bGB-/.test(where)) return profile;
  const number = ukCompanyNumber(flat.companyNumber ?? "");
  if (!number) return profile;
  let found;
  try {
    found = await lookupCompaniesHouse({ companyNumber: number, retrievedAt, read, store });
  } catch {
    return profile;
  }
  if (!found.ok) return profile;
  const ch = found.profile;
  const nameOk = namesAgree(ch.legalName, flat.name);
  const gleifActive = String(flat.entityStatus ?? "").toUpperCase() === "ACTIVE";
  const chActive = ch.status.toLowerCase() === "active";
  const statusOk = gleifActive === chActive;
  const f = profile.fields;
  const next: VerifiedProfile = {
    ...profile,
    fields: {
      ...f,
      legalName: {
        ...f.legalName,
        status: nameOk ? "CROSS_VERIFIED" : "CONFLICTING",
        note: nameOk
          ? `Matches Companies House company ${number} ("${ch.legalName}").`
          : `Companies House company ${number} is named "${ch.legalName}". Check which name is current.`,
      },
      entityStatus: {
        ...f.entityStatus,
        status: statusOk ? "CROSS_VERIFIED" : "CONFLICTING",
        note: statusOk
          ? `Companies House also lists this company as ${ukStatusLabel(ch.status).toLowerCase()}.`
          : `Companies House lists this company as ${ukStatusLabel(ch.status).toLowerCase()}. GLEIF and Companies House disagree.`,
      },
      registrationNumber: {
        ...f.registrationNumber,
        status: "CROSS_VERIFIED",
        note: `Companies House has a record for ${number}.`,
      },
      registeredAddress: ch.registeredAddress
        ? { ...f.registeredAddress, note: `Companies House registered office: ${ch.registeredAddress}.` }
        : f.registeredAddress,
    },
    sourcesUsed: profile.sourcesUsed.includes(COMPANIES_HOUSE_SOURCE)
      ? profile.sourcesUsed
      : [...profile.sourcesUsed, COMPANIES_HOUSE_SOURCE],
    attribution: COMPANIES_HOUSE_ATTRIBUTION,
  };
  if (!nameOk || !statusOk) next.verificationStatus = "CONFLICTING";
  return next;
}

export function defaultSecUserAgent(env: NodeJS.ProcessEnv = process.env): string {
  const ua = (env.SEC_USER_AGENT ?? env.NORO_SEC_USER_AGENT ?? "").trim();
  return ua || "NORO-Verify/1.0 (https://n0ro.com/verify; verify@n0ro.com)";
}

async function lookupSecByName(
  name: string,
  fetchImpl: VerifyTransport,
  secUserAgent = defaultSecUserAgent(),
): Promise<{ cik: string; ticker: string; title: string } | null> {
  try {
    const res = await fetchImpl("https://www.sec.gov/files/company_tickers.json", {
      headers: {
        "user-agent": secUserAgent,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Record<
      string,
      { cik_str?: number; ticker?: string; title?: string }
    >;
    const want = normalizeName(name);
    let best: { cik: string; ticker: string; title: string; score: number } | null = null;
    for (const row of Object.values(json)) {
      const title = String(row.title ?? "").trim();
      if (!title) continue;
      const norm = normalizeName(title);
      let score = 0;
      if (norm === want) score = 100;
      else if (norm.startsWith(want) || want.startsWith(norm)) score = 70;
      else if (norm.includes(want) || want.includes(norm)) score = 40;
      else continue;
      if (!best || score > best.score) {
        best = {
          cik: String(row.cik_str ?? "").padStart(10, "0"),
          ticker: String(row.ticker ?? "").trim().toUpperCase(),
          title,
          score,
        };
      }
    }
    if (!best || best.score < 70) return null;
    return { cik: best.cik, ticker: best.ticker, title: best.title };
  } catch {
    return null;
  }
}

export function defaultVerifyUserAgent(env: NodeJS.ProcessEnv = process.env): string {
  const ua = (env.NORO_GLEIF_USER_AGENT ?? "").trim();
  const contact = (env.NORO_GLEIF_CONTACT ?? env.NORO_VERIFY_CONTACT ?? "").trim();
  if (ua && contact) return `${ua} (${contact})`;
  if (ua) return ua;
  if (contact) return `NORO-Verify/1.0 (${contact})`;
  return "NORO-Verify/1.0 (https://n0ro.com/verify; verify@n0ro.com)";
}

export type VerifyRunInput = {
  query?: string;
  lei?: string;
  /** Official number of a company already saved in the local registry. */
  companyNumber?: string;
  country?: string;
  registry?: string;
  fetchImpl?: VerifyTransport;
  env?: NodeJS.ProcessEnv;
  includeSec?: boolean;
  /** Local store for a saved GLEIF check. Tests pass a memory store. */
  recordStore?: VerifyCheckStore;
  /** Ask GLEIF again and keep the previous retrieval time on the saved record. */
  refresh?: boolean;
  /** Fixture or approved reader. Absent means the live client is used when COMPANIES_HOUSE_API_KEY is set. */
  companiesHouseRead?: CompaniesHouseReader;
  /** Fixture name search. Absent means the live client is used when the key is set. */
  companiesHouseSearch?: CompaniesHouseSearch;
  companiesHouseStore?: CompaniesHouseStore;
};

/** Companies House answers are kept for the life of the process so a repeat check sends no request. */
const sharedCompaniesHouseStore = createMemoryCompaniesHouseStore();

export type VerifyRunResult =
  | {
      ok: true;
      kind: "profile";
      profile: VerifiedProfile;
      /** Optional local US registry matches — SOURCE_ATTRIBUTED identity only, never mailbox-verified. */
      registryCandidates?: RegistryVerifyCandidate[];
      savedCompany?: SavedCompanyHit;
      storedVerify?: StoredVerifyView;
      cacheHit?: boolean;
    }
  | {
      ok: true;
      kind: "saved";
      savedCompany: SavedCompanyHit;
      storedVerify?: StoredVerifyView;
      cacheHit?: boolean;
    }
  | {
      ok: true;
      kind: "ambiguous";
      query: string;
      candidates: VerifyCandidate[];
      retrievedAt: string;
      registryCandidates?: RegistryVerifyCandidate[];
      savedCompany?: SavedCompanyHit;
      storedVerify?: StoredVerifyView;
      cacheHit?: boolean;
    }
  | {
      ok: false;
      code: string;
      message: string;
      /** UK companies with similar names, from Companies House, when GLEIF has no match. */
      ukCandidates?: UkCompanyCandidate[];
      registryCandidates?: RegistryVerifyCandidate[];
      savedCompany?: SavedCompanyHit;
      storedVerify?: StoredVerifyView;
      cacheHit?: boolean;
    };

export async function runVerify(input: VerifyRunInput): Promise<VerifyRunResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const env = input.env ?? process.env;
  const ua = defaultVerifyUserAgent(env);
  const retrievedAt = nowIso();
  const includeSec = input.includeSec !== false;
  const useCache = !input.fetchImpl && !input.refresh;
  const store = input.recordStore ?? (await openRegistryVerifyCheckStore(env));
  const leiHint = leiHintOf(input.lei, input.query);
  if (store && leiHint && !input.refresh) {
    const stored = await store.get(leiHint).catch(() => null);
    if (stored) return { ...resultFromStored(stored), cacheHit: false };
  }
  const run = () => runVerifyFresh(input, { fetchImpl, env, ua, retrievedAt, includeSec, useCache, store, leiHint });
  if (store && leiHint) return flightForLei(leiHint, input.refresh === true, run);
  return run();
}

const leiFlights = new Map<string, Promise<VerifyRunResult>>();

function flightForLei(lei: string, refresh: boolean, run: () => Promise<VerifyRunResult>): Promise<VerifyRunResult> {
  const key = `${lei}:${refresh ? "refresh" : "check"}`;
  const existing = leiFlights.get(key);
  if (existing) return existing;
  const flight = run().finally(() => {
    if (leiFlights.get(key) === flight) leiFlights.delete(key);
  });
  leiFlights.set(key, flight);
  return flight;
}

async function runVerifyFresh(
  input: VerifyRunInput,
  ctx: {
    fetchImpl: VerifyTransport;
    env: NodeJS.ProcessEnv;
    ua: string;
    retrievedAt: string;
    includeSec: boolean;
    useCache: boolean;
    store: VerifyCheckStore | null;
    leiHint: string;
  },
): Promise<VerifyRunResult> {
  const { fetchImpl, ua, retrievedAt, includeSec, useCache, store, leiHint } = ctx;
  // A fixture transport or fixture reader means a test run: never open a live Companies House client then.
  const fixtures = Boolean(input.companiesHouseRead || input.companiesHouseSearch || input.fetchImpl);
  const live = fixtures ? null : liveCompaniesHouseClient(ctx.env);
  const chRead = input.companiesHouseRead ?? live?.read;
  const chSearch = input.companiesHouseSearch ?? live?.search;
  const chStore = input.companiesHouseStore ?? sharedCompaniesHouseStore;
  const cacheKey = verifyCacheKey({
    query: input.query,
    lei: input.lei,
    includeSec,
    companyNumber: input.companyNumber,
  });
  if (useCache) {
    const cached = getCachedVerify(cacheKey);
    if (cached) return { ...cached, cacheHit: true };
  }

  const leiRaw = (input.lei ?? "").trim();
  const queryRaw = (input.query ?? "").trim();
  const companyNumber = (input.companyNumber ?? "").trim();
  if ((input.registry ?? "").trim().toUpperCase() === "CH" && companyNumber) {
    let found: Awaited<ReturnType<typeof lookupCompaniesHouse>>;
    try {
      found = await lookupCompaniesHouse({ companyNumber, retrievedAt, read: chRead, store: chStore });
    } catch {
      return {
        ok: false,
        code: "upstream_failure",
        message: "Companies House is temporarily unavailable. Try again in a moment.",
      };
    }
    if (!found.ok) {
      return {
        ok: false,
        code: found.reason,
        message: found.reason === "key_required"
          ? "Companies House lookup needs an approved API key. No request was sent."
          : found.reason === "invalid_company_number"
            ? "That is not a UK company number."
            : "No Companies House record for that company number.",
      };
    }
    const profile = found.profile;
    return {
      ok: true,
      kind: "profile",
      profile: profileFromCompaniesHouse(
        profile,
        (input.query ?? "").trim() || profile.companyNumber,
        "COMPANY_NUMBER",
        "Not checked in GLEIF for this lookup. Many UK companies have no LEI.",
      ),
      savedCompany: {
        companyId: profile.companyId,
        matchedBy: "company_number",
        recordId: profile.companyId,
        legalName: profile.legalName,
        companyNumber: profile.companyNumber,
        country: profile.country,
        registry: profile.registry,
        sourceCode: profile.sourceCode,
        sourceUrl: profile.sourceUrl,
        licenceId: "companies-house-public",
        snapshotDate: profile.retrievedAt.slice(0, 10),
      },
      storedVerify: {
        companyId: profile.companyId,
        source: profile.source,
        sourceUrl: profile.sourceUrl,
        retrievedAt: profile.retrievedAt,
        previousRetrievedAt: null,
        fromStoredRecord: profile.fromStoredRecord,
        saveFailed: false,
      },
    };
  }
  const result = !leiRaw && !queryRaw && companyNumber
    ? await loadSavedOnly(input)
    : await attachSavedCompany(
        await runVerifyUncached({
          fetchImpl,
          ua,
          secUa: defaultSecUserAgent(ctx.env),
          retrievedAt,
          includeSec,
          leiRaw,
          queryRaw,
          chRead,
          chSearch,
          chStore,
        }),
        input,
      );
  const remembered = store ? await rememberVerifyCheck(store, result, leiHint, retrievedAt) : result;
  if (useCache) setCachedVerify(cacheKey, remembered);
  return { ...remembered, cacheHit: false };
}

function leiHintOf(lei?: string, query?: string): string {
  const raw = (lei || query || "").trim();
  return isValidLei(raw) ? normalizeLei(raw) : "";
}

function resultFromStored(stored: StoredVerifyCheck): VerifyRunResult {
  const storedVerify = viewOf(stored, true);
  if (stored.outcome === "profile" && stored.profile) {
    return { ok: true, kind: "profile", profile: stored.profile, storedVerify };
  }
  return {
    ok: false,
    code: "not_found",
    message: stored.message || "No GLEIF record for that LEI.",
    storedVerify,
  };
}

async function rememberVerifyCheck(
  store: VerifyCheckStore,
  result: VerifyRunResult,
  leiHint: string,
  retrievedAt: string,
): Promise<VerifyRunResult> {
  try {
    if (result.ok && result.kind === "profile") {
      const check = checkFromProfile(result.profile);
      if (!check) return result;
      const saved = await saveVerifyCheckWithRetry(store, check);
      const persisted = saved ? await store.get(check.lei).catch(() => null) : null;
      return { ...result, storedVerify: { ...viewOf(persisted ?? check, false), saveFailed: !saved } };
    }
    if (!result.ok && result.code === "not_found" && leiHint) {
      const check: StoredVerifyCheck = {
        companyId: leiHint,
        lei: leiHint,
        outcome: "not_found",
        source: "GLEIF",
        sourceUrl: `https://search.gleif.org/#/record/${encodeURIComponent(leiHint)}`,
        retrievedAt,
        previousRetrievedAt: null,
        legalName: null,
        message: result.message,
        profile: null,
      };
      const saved = await saveVerifyCheckWithRetry(store, check);
      const persisted = saved ? await store.get(check.lei).catch(() => null) : null;
      return { ...result, storedVerify: { ...viewOf(persisted ?? check, false), saveFailed: !saved } };
    }
  } catch {
    return result;
  }
  return result;
}

async function loadSavedOnly(input: VerifyRunInput): Promise<VerifyRunResult> {
  const saved = await loadSavedCompanyForVerify({
    companyNumber: input.companyNumber,
    country: input.country,
    registry: input.registry,
  });
  if (!saved.available) {
    return {
      ok: false,
      code: saved.reason,
      message: "The local company registry could not be read.",
    };
  }
  if (!saved.found) {
    if (saved.reason === "ambiguous") {
      return {
        ok: false,
        code: "ambiguous_company",
        message: "More than one saved company has that number. Pass country and registry.",
      };
    }
    return { ok: false, code: "not_found", message: "No saved company for that number." };
  }
  return { ok: true, kind: "saved", savedCompany: toSavedCompanyHit(saved) };
}

async function attachSavedCompany(result: VerifyRunResult, input: VerifyRunInput): Promise<VerifyRunResult> {
  const query = (input.query ?? "").trim();
  const lei = (input.lei ?? "").trim() || (isValidLei(query) ? query : "");
  const companyNumber = (input.companyNumber ?? "").trim();
  if (!lei && !companyNumber) return result;
  const saved = await loadSavedCompanyForVerify({
    lei: lei || undefined,
    companyNumber: lei ? undefined : companyNumber,
    country: input.country,
    registry: input.registry,
  });
  if (!saved.available || !saved.found) return result;
  return { ...result, savedCompany: toSavedCompanyHit(saved) };
}

async function runVerifyUncached(opts: {
  fetchImpl: VerifyTransport;
  ua: string;
  secUa: string;
  retrievedAt: string;
  includeSec: boolean;
  leiRaw: string;
  queryRaw: string;
  chRead?: CompaniesHouseReader;
  chSearch?: CompaniesHouseSearch;
  chStore: CompaniesHouseStore;
}): Promise<VerifyRunResult> {
  const { fetchImpl, ua, secUa, retrievedAt, includeSec, leiRaw, queryRaw, chRead, chSearch, chStore } = opts;
  const crossCheck = (profile: VerifiedProfile, flat: GleifFlat) =>
    crossCheckWithCompaniesHouse(profile, flat, chRead, chStore, retrievedAt);

  // Allow pasting an LEI into the query box.
  const leiFromQuery =
    !leiRaw && /^[A-Z0-9]{20}$/i.test(queryRaw) && isValidLei(normalizeLei(queryRaw))
      ? normalizeLei(queryRaw)
      : "";
  const effectiveLei = leiRaw || leiFromQuery;
  if (effectiveLei) {
    const lei = normalizeLei(effectiveLei);
    if (!isValidLei(lei)) {
      return { ok: false, code: "invalid_lei", message: "That LEI failed the check-digit test." };
    }
    let got: { ok: boolean; status: number; json: unknown };
    try {
      got = await gleifGet(`/lei-records/${encodeURIComponent(lei)}`, undefined, fetchImpl, ua);
    } catch {
      return {
        ok: false,
        code: "upstream_timeout",
        message: "GLEIF timed out or was unreachable. Try again in a moment.",
      };
    }
    if (got.status === 404) {
      return { ok: false, code: "not_found", message: "No GLEIF record for that LEI." };
    }
    if (!got.ok) {
      return {
        ok: false,
        code: "upstream_failure",
        message: `Company registries are temporarily unavailable (GLEIF HTTP ${got.status}).`,
      };
    }
    const parsed = GleifOneSchema.safeParse(got.json);
    if (!parsed.success || !parsed.data.data) {
      return { ok: false, code: "not_found", message: "No GLEIF record for that LEI." };
    }
    const flat = flattenGleifRecord(parsed.data.data);
    if (!flat) return { ok: false, code: "not_found", message: "Empty GLEIF record." };
    let sec: { cik: string; ticker: string; title: string } | null = null;
    if (includeSec) sec = await lookupSecByName(flat.name, fetchImpl, secUa);
    const leiProfile = profileFromFlat((queryRaw || lei).trim() || lei, "LEI", flat, retrievedAt, {
      secCik: sec?.cik ?? null,
      secTicker: sec?.ticker ?? null,
      secNote: sec
        ? `Matched SEC issuer title "${sec.title}" by name similarity — SINGLE_SOURCE, not cross-proven to this LEI.`
        : "No close SEC EDGAR issuer title match.",
    });
    return { ok: true, kind: "profile", profile: await crossCheck(leiProfile, flat) };
  }

  const query = queryRaw;
  if (!query) {
    return { ok: false, code: "invalid_query", message: "Provide a company name or LEI." };
  }

  // Domain-ish input: strip scheme/path and try the registrable label as a name hint.
  let nameQuery = query;
  let matchedBy: VerifiedProfile["matchedBy"] = "NAME";
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(query) || /^https?:\/\//i.test(query)) {
    matchedBy = "DOMAIN";
    try {
      const host = query.includes("://") ? new URL(query).hostname : query;
      nameQuery = host.replace(/^www\./i, "").split(".")[0] ?? query;
    } catch {
      nameQuery = query;
    }
  }

  let got: { ok: boolean; status: number; json: unknown };
  try {
    got = await gleifGet(
      "/lei-records",
      { "filter[entity.legalName]": nameQuery, "page[size]": "10" },
      fetchImpl,
      ua,
    );
  } catch {
    return {
      ok: false,
      code: "upstream_timeout",
      message: "GLEIF timed out or was unreachable. Try again in a moment.",
    };
  }
  if (!got.ok && got.status !== 404) {
    return {
      ok: false,
      code: "upstream_failure",
      message: `Company registries are temporarily unavailable (GLEIF HTTP ${got.status}).`,
    };
  }
  let flats = parseList(got.json);
  // Retry with common legal-form completion when the raw token is too short/generic.
  if (!flats.length && nameQuery.split(/\s+/).length === 1) {
    for (const suffix of [" Inc.", " Corporation", " Ltd.", " Limited", " GmbH", " AG"]) {
      try {
        const retry = await gleifGet(
          "/lei-records",
          { "filter[entity.legalName]": `${nameQuery}${suffix}`, "page[size]": "5" },
          fetchImpl,
          ua,
        );
        flats = parseList(retry.json);
        if (flats.length) break;
      } catch {
        // Suffix retries are best-effort; keep going.
      }
    }
  }
  if (!flats.length) {
    const registry = await lookupRegistryForVerify({ query: nameQuery });
    const uk = await searchUk(nameQuery, query, matchedBy, { chRead, chSearch, chStore, retrievedAt });
    if (uk.profile) {
      return { ok: true, kind: "profile", profile: uk.profile, registryCandidates: registry.candidates };
    }
    if (uk.candidates.length) {
      return {
        ok: false,
        code: "not_found",
        message: "No GLEIF match. Companies House has UK companies with similar names. Pick the right one.",
        ukCandidates: uk.candidates,
        registryCandidates: registry.candidates,
      };
    }
    return {
      ok: false,
      code: "not_found",
      message: "No official GLEIF legal-name match for that query. Try a fuller legal name or an LEI.",
      registryCandidates: registry.candidates,
    };
  }

  const candidates = flats
    .map((row) => toCandidate(row, nameQuery))
    .sort((a, b) => b.score - a.score || a.lei.localeCompare(b.lei));

  const top = candidates[0]!;
  const second = candidates[1];
  // Never auto-pick a weak lexical match (e.g. "Stripe, Inc." → "ACCENT STRIPE, INC.").
  const clearWinner =
    top.score >= 50 ||
    (candidates.length === 1 && top.score >= 30) ||
    (Boolean(second) && top.score >= 35 && top.score - second!.score >= 25);

  const registry = await lookupRegistryForVerify({ query: nameQuery });

  if (!clearWinner) {
    return {
      ok: true,
      kind: "ambiguous",
      query,
      candidates: candidates.slice(0, 5),
      retrievedAt,
      registryCandidates: registry.candidates,
    };
  }

  const winner = flats.find((f) => f.lei === top.lei) ?? flats[0]!;
  let sec: { cik: string; ticker: string; title: string } | null = null;
  if (includeSec) sec = await lookupSecByName(winner.name, fetchImpl, secUa);
  const named = profileFromFlat(query, matchedBy, winner, retrievedAt, {
    secCik: sec?.cik ?? null,
    secTicker: sec?.ticker ?? null,
    secNote: sec
      ? `Matched SEC issuer title "${sec.title}" by name similarity — SINGLE_SOURCE, not cross-proven to this LEI.`
      : "No close SEC EDGAR issuer title match.",
  });
  const profile = await crossCheck(named, winner);
  if (candidates.length > 1 && top.score < 50) {
    profile.verificationStatus = "AMBIGUOUS";
    profile.candidates = candidates.slice(0, 5);
  }
  return { ok: true, kind: "profile", profile, registryCandidates: registry.candidates };
}

/**
 * Companies House name search, used only when GLEIF has no match.
 * One legal-name match (exact, or the query plus a legal form such as "Ltd") becomes the profile.
 * Anything else is offered as candidates. NORO never picks between several companies.
 */
async function searchUk(
  nameQuery: string,
  query: string,
  matchedBy: VerifiedProfile["matchedBy"],
  ctx: {
    chRead?: CompaniesHouseReader;
    chSearch?: CompaniesHouseSearch;
    chStore: CompaniesHouseStore;
    retrievedAt: string;
  },
): Promise<{ profile: VerifiedProfile | null; candidates: UkCompanyCandidate[] }> {
  if (!ctx.chSearch) return { profile: null, candidates: [] };
  let hits;
  try {
    hits = await ctx.chSearch(nameQuery);
  } catch {
    return { profile: null, candidates: [] };
  }
  const candidates: UkCompanyCandidate[] = hits.flatMap((hit) => {
    const companyId = companiesHouseCompanyId(hit.companyNumber);
    return companyId ? [{ ...hit, companyId }] : [];
  });
  const exact = candidates.filter((c) => isLegalFormCompletion(nameQuery, c.legalName));
  if (exact.length === 1 && ctx.chRead) {
    try {
      const found = await lookupCompaniesHouse({
        companyNumber: exact[0]!.companyNumber,
        retrievedAt: ctx.retrievedAt,
        read: ctx.chRead,
        store: ctx.chStore,
      });
      if (found.ok) {
        return {
          profile: profileFromCompaniesHouse(found.profile, query, matchedBy, "No GLEIF record matched this name."),
          candidates: [],
        };
      }
    } catch {
      // Fall back to offering the candidates.
    }
  }
  return { profile: null, candidates };
}
