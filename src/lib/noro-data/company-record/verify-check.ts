import type { VerifiedProfile } from "../verify/types";
import { isValidLei, normalizeLei } from "../v4/acquire/gleif/lei";

export type StoredVerifyCheck = {
  companyId: string;
  lei: string;
  outcome: "profile" | "not_found";
  source: string;
  sourceUrl: string | null;
  retrievedAt: string;
  /** Set when a newer check replaces this record. Null on the first save. */
  previousRetrievedAt: string | null;
  legalName: string | null;
  message: string | null;
  profile: VerifiedProfile | null;
};

export type StoredVerifyView = {
  companyId: string;
  source: string;
  sourceUrl: string | null;
  retrievedAt: string;
  previousRetrievedAt: string | null;
  fromStoredRecord: boolean;
  saveFailed: boolean;
};

export type VerifyCheckStore = {
  get(lei: string): Promise<StoredVerifyCheck | null>;
  save(check: StoredVerifyCheck): Promise<void>;
};

export function createMemoryVerifyCheckStore(): VerifyCheckStore {
  const rows = new Map<string, StoredVerifyCheck>();
  return {
    async get(lei: string) {
      return rows.get(normalizeLei(lei)) ?? null;
    },
    async save(check: StoredVerifyCheck) {
      const key = normalizeLei(check.lei);
      const prior = rows.get(key);
      rows.set(key, withPreviousDate(prior, check, key));
    },
  };
}

export function checkFromProfile(profile: VerifiedProfile): StoredVerifyCheck | null {
  const raw = profile.fields.lei.value;
  if (typeof raw !== "string" || !isValidLei(raw)) return null;
  const lei = normalizeLei(raw);
  const legal = profile.fields.legalName;
  return {
    companyId: lei,
    lei,
    outcome: "profile",
    source: legal.source,
    sourceUrl: legal.sourceUrl,
    retrievedAt: legal.retrievedAt,
    previousRetrievedAt: null,
    legalName: typeof legal.value === "string" ? legal.value : null,
    message: null,
    profile,
  };
}

export function viewOf(check: StoredVerifyCheck, fromStoredRecord: boolean): StoredVerifyView {
  return {
    companyId: check.companyId,
    source: check.source,
    sourceUrl: check.sourceUrl,
    retrievedAt: check.retrievedAt,
    previousRetrievedAt: check.previousRetrievedAt,
    fromStoredRecord,
    saveFailed: false,
  };
}

type Facts = {
  lei?: string;
  verifyCheck?: StoredVerifyCheck;
};

let registryClient: { url: string; db: { $queryRaw: Function; $executeRaw: Function; $disconnect: () => Promise<void> } } | null = null;

/** Local registry only. Off unless NORO_VERIFY_RECORD_SAVE=1 and the registry URL is loopback. */
export async function openRegistryVerifyCheckStore(
  env: NodeJS.ProcessEnv = process.env,
): Promise<VerifyCheckStore | null> {
  if (env.NORO_VERIFY_RECORD_SAVE !== "1") return null;
  const { assertRegistryDatabaseUrl } = await import("../company-data/registry-url");
  const gate = assertRegistryDatabaseUrl(env.NORO_REGISTRY_DATABASE_URL, { env });
  if (!gate.ok) return null;
  const { PrismaClient, Prisma } = await import("@prisma/client");
  if (!registryClient || registryClient.url !== gate.url) {
    if (registryClient) void registryClient.db.$disconnect().catch(() => undefined);
    registryClient = {
      url: gate.url,
      db: new PrismaClient({ datasources: { db: { url: gate.url } }, log: ["error"] }),
    };
  }
  const db = registryClient.db;

  return {
    async get(lei: string) {
      const key = normalizeLei(lei);
      const rows = await db.$queryRaw(
        Prisma.sql`SELECT facts FROM "NoroRegistryCompany" WHERE facts LIKE ${`%"lei":"${key}"%`} LIMIT 1`,
      );
      const facts = parseFacts(rows[0]?.facts);
      const check = facts.verifyCheck;
      if (!check || normalizeLei(check.lei) !== key) return null;
      return check;
    },
    async save(check: StoredVerifyCheck) {
      const key = normalizeLei(check.lei);
      const existing = await db.$queryRaw(
        Prisma.sql`SELECT id, facts FROM "NoroRegistryCompany" WHERE facts LIKE ${`%"lei":"${key}"%`} OR id = ${key} LIMIT 1`,
      );
      const prior = parseFacts(existing[0]?.facts);
      const next = withPreviousDate(prior.verifyCheck ?? null, check, key);
      const facts = JSON.stringify({ ...prior, lei: key, verifyCheck: next });
      if (existing[0]?.id) {
        await db.$executeRaw(
          Prisma.sql`UPDATE "NoroRegistryCompany" SET facts = ${facts}, "sourceUrl" = COALESCE(${check.sourceUrl}, "sourceUrl") WHERE id = ${existing[0].id}`,
        );
        return;
      }
      const profile = check.profile;
      const jurisdiction = textOr(profile?.fields.jurisdiction.value, "LEI");
      const country = /^[A-Z]{2}/.test(jurisdiction) ? jurisdiction.slice(0, 2) : "XX";
      const companyNumber = textOr(profile?.fields.registrationNumber.value, key);
      const legalName = check.legalName || key;
      await db.$executeRaw(Prisma.sql`
        INSERT INTO "NoroRegistryCompany" (
          id, jurisdiction, "companyNumber", "legalName", "nameNormalised", status, "companyType",
          "registeredAddress", facts, flags, "inConservative", source, "sourceUrl", "licenceId",
          "snapshotDate", "datasetTags", country, "sourceCode", "sourceRecordId", "recordStatus"
        ) VALUES (
          ${key}, ${jurisdiction}, ${companyNumber}, ${legalName}, ${legalName.toUpperCase()},
          ${textOr(profile?.fields.entityStatus.value, "Unknown")},
          ${textOr(profile?.fields.legalForm.value, "Unknown")},
          ${"{}"}, ${facts}, ${"{}"}, false, ${check.source}, ${check.sourceUrl ?? ""}, ${"gleif-public"},
          ${check.retrievedAt.slice(0, 10)}, ${Prisma.sql`ARRAY[]::text[]`}, ${country}, ${"gleif"}, ${key}, ${"active"}
        )
        ON CONFLICT (id) DO UPDATE SET
          facts = EXCLUDED.facts,
          "sourceUrl" = EXCLUDED."sourceUrl",
          "snapshotDate" = EXCLUDED."snapshotDate"
      `);
    },
  };
}

function withPreviousDate(prior: StoredVerifyCheck | null | undefined, check: StoredVerifyCheck, key: string): StoredVerifyCheck {
  const previousRetrievedAt = prior && prior.retrievedAt !== check.retrievedAt
    ? prior.retrievedAt
    : prior?.previousRetrievedAt ?? null;
  return { ...check, lei: key, companyId: key, previousRetrievedAt };
}

export async function saveVerifyCheckWithRetry(store: VerifyCheckStore, check: StoredVerifyCheck, attempts = 2): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await store.save(check);
      return true;
    } catch {
      // One retry covers a transient write. A second failure is reported to the caller.
    }
  }
  return false;
}

function textOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function parseFacts(raw: unknown): Facts {
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as Facts;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
