import { createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, unlinkSync, statSync } from "node:fs";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB vertical-slice limit
const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;

export const MARKETPLACE_MAX_UPLOAD_BYTES = MAX_UPLOAD_BYTES;
export const MARKETPLACE_MAX_EVIDENCE_BYTES = MAX_EVIDENCE_BYTES;
export const MARKETPLACE_MAX_ROWS = 250_000;
export const MARKETPLACE_MAX_COLUMNS = 200;

/**
 * Fail closed in production if NORO_DATA_ROOT is unset.
 * Without it, files would land under cwd `.noro-data`, which is ephemeral on Fly.
 * Does not log or return the path value to callers' error channels beyond a code.
 */
export function assertMarketplaceStorageConfigured(env: NodeJS.ProcessEnv = process.env): void {
  const prod = env.NODE_ENV === "production" || Boolean(env.FLY_APP_NAME?.trim());
  if (prod && !env.NORO_DATA_ROOT?.trim()) {
    throw Object.assign(new Error("marketplace_storage_unconfigured"), {
      code: "marketplace_storage_unconfigured",
      message:
        "NORO_DATA_ROOT must be set for marketplace file storage in production (expected durable volume, e.g. /data).",
    });
  }
}

export function marketplaceRoot(): string {
  assertMarketplaceStorageConfigured();
  const root = (process.env.NORO_DATA_ROOT?.trim() || path.join(process.cwd(), ".noro-data")).replace(/\/$/, "");
  return path.join(root, "marketplace");
}

function assertSafeSegment(segment: string, label: string) {
  if (!segment || segment.includes("..") || segment.includes("/") || segment.includes("\\") || segment.includes("\0")) {
    throw Object.assign(new Error(`invalid_${label}`), { code: "invalid_path" });
  }
}

export function ownerDatasetDir(accountId: string, datasetId: string): string {
  assertSafeSegment(accountId, "account");
  assertSafeSegment(datasetId, "dataset");
  return path.join(marketplaceRoot(), accountId, datasetId);
}

export async function ensureOwnerDatasetDir(accountId: string, datasetId: string): Promise<string> {
  const dir = ownerDatasetDir(accountId, datasetId);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function newStorageKey(kind: "upload" | "evidence" | "processed", ext: string): string {
  const safeExt = ext.replace(/[^a-z0-9.]/gi, "").slice(0, 12) || "bin";
  return `${kind}_${Date.now()}_${randomBytes(8).toString("hex")}.${safeExt}`;
}

export async function writeUploadStream(
  accountId: string,
  datasetId: string,
  storageKey: string,
  source: Readable,
  maxBytes: number,
): Promise<{ byteSize: number; sha256: string }> {
  assertSafeSegment(storageKey, "storageKey");
  const dir = await ensureOwnerDatasetDir(accountId, datasetId);
  const dest = path.join(dir, storageKey);
  if (!dest.startsWith(dir + path.sep)) throw Object.assign(new Error("path_traversal"), { code: "invalid_path" });

  const hash = createHash("sha256");
  let byteSize = 0;
  const out = createWriteStream(dest, { mode: 0o600 });

  source.on("data", (chunk: Buffer | string) => {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    byteSize += buf.length;
    if (byteSize > maxBytes) {
      source.destroy(Object.assign(new Error("file_too_large"), { code: "file_too_large" }));
      return;
    }
    hash.update(buf);
  });

  try {
    await pipeline(source, out);
  } catch (e) {
    try {
      unlinkSync(dest);
    } catch {
      /* ignore */
    }
    throw e;
  }
  return { byteSize, sha256: hash.digest("hex") };
}

export async function writeUploadBuffer(
  accountId: string,
  datasetId: string,
  storageKey: string,
  buf: Buffer,
  maxBytes: number,
): Promise<{ byteSize: number; sha256: string }> {
  if (buf.length > maxBytes) throw Object.assign(new Error("file_too_large"), { code: "file_too_large" });
  assertSafeSegment(storageKey, "storageKey");
  const dir = await ensureOwnerDatasetDir(accountId, datasetId);
  const dest = path.join(dir, storageKey);
  if (!dest.startsWith(dir + path.sep)) throw Object.assign(new Error("path_traversal"), { code: "invalid_path" });
  await writeFile(dest, buf, { mode: 0o600 });
  return { byteSize: buf.length, sha256: createHash("sha256").update(buf).digest("hex") };
}

export function openUploadReadStream(accountId: string, datasetId: string, storageKey: string) {
  assertSafeSegment(storageKey, "storageKey");
  const dir = ownerDatasetDir(accountId, datasetId);
  const dest = path.join(dir, storageKey);
  if (!dest.startsWith(dir + path.sep)) throw Object.assign(new Error("path_traversal"), { code: "invalid_path" });
  if (!existsSync(dest)) throw Object.assign(new Error("not_found"), { code: "not_found" });
  return createReadStream(dest);
}

export async function readUploadBuffer(accountId: string, datasetId: string, storageKey: string): Promise<Buffer> {
  assertSafeSegment(storageKey, "storageKey");
  const dir = ownerDatasetDir(accountId, datasetId);
  const dest = path.join(dir, storageKey);
  if (!dest.startsWith(dir + path.sep)) throw Object.assign(new Error("path_traversal"), { code: "invalid_path" });
  const st = statSync(dest);
  if (st.size > MAX_UPLOAD_BYTES) throw Object.assign(new Error("file_too_large"), { code: "file_too_large" });
  return readFile(dest);
}

export async function deleteUpload(accountId: string, datasetId: string, storageKey: string): Promise<void> {
  assertSafeSegment(storageKey, "storageKey");
  const dir = ownerDatasetDir(accountId, datasetId);
  const dest = path.join(dir, storageKey);
  if (!dest.startsWith(dir + path.sep)) return;
  try {
    unlinkSync(dest);
  } catch {
    /* ignore */
  }
}

export async function cleanupDatasetFiles(accountId: string, datasetId: string): Promise<void> {
  const dir = ownerDatasetDir(accountId, datasetId);
  if (!existsSync(dir)) return;
  await rm(dir, { recursive: true, force: true });
}

/** Ensure marketplace root exists (local/dev). */
export function ensureMarketplaceRoot(): void {
  const root = marketplaceRoot();
  if (!existsSync(root)) mkdirSync(root, { recursive: true, mode: 0o700 });
}
