/**
 * Safe cleanup of abandoned / orphan marketplace files.
 * Never deletes another seller's tree or anything outside marketplace root.
 */

import { existsSync, readdirSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { marketplaceRoot, ownerDatasetDir } from "./storage";
import type { MarketplaceRepository } from "./types";

export type CleanupReport = {
  dryRun: boolean;
  scannedAccounts: number;
  scannedDatasets: number;
  removedDirs: string[];
  wouldRemoveDirs: string[];
  skipped: string[];
  errors: string[];
};

function isSafeRelative(root: string, candidate: string): boolean {
  const resolved = path.resolve(candidate);
  const base = path.resolve(root);
  return resolved === base || resolved.startsWith(base + path.sep);
}

/**
 * Remove on-disk dataset dirs that are marked DELETED in the repository,
 * or orphan dirs with no matching dataset id (only when `removeOrphans` is true).
 */
export async function cleanupMarketplaceStorage(input: {
  repo: MarketplaceRepository;
  removeOrphans?: boolean;
  /** Default true — report only; set false to actually delete DELETED/orphan dirs. */
  dryRun?: boolean;
  /** Only touch these account ids (safety). Empty = all known owners from repo listings. */
  accountIds?: string[];
}): Promise<CleanupReport> {
  const dryRun = input.dryRun !== false;
  const report: CleanupReport = {
    dryRun,
    scannedAccounts: 0,
    scannedDatasets: 0,
    removedDirs: [],
    wouldRemoveDirs: [],
    skipped: [],
    errors: [],
  };
  const root = marketplaceRoot();
  if (!existsSync(root)) return report;

  const accountIds = new Set(input.accountIds || []);
  if (!accountIds.size) {
    for (const p of await input.repo.listProfiles()) {
      if (p.role === "seller" || p.role === "admin") accountIds.add(p.accountId);
    }
  }

  for (const accountId of accountIds) {
    report.scannedAccounts += 1;
    const accountDir = path.join(root, accountId);
    if (!existsSync(accountDir) || !isSafeRelative(root, accountDir)) {
      report.skipped.push(`missing:${accountId}`);
      continue;
    }

    const datasets = await input.repo.listDatasetsByOwner(accountId);
    const byId = new Map(datasets.map((d) => [d.id, d]));
    let entries: string[] = [];
    try {
      entries = readdirSync(accountDir);
    } catch (e) {
      report.errors.push(String((e as Error).message || e).slice(0, 120));
      continue;
    }

    for (const datasetId of entries) {
      if (datasetId === "." || datasetId === ".." || datasetId.includes("..")) continue;
      report.scannedDatasets += 1;
      const dir = ownerDatasetDir(accountId, datasetId);
      if (!isSafeRelative(root, dir)) {
        report.skipped.push(`unsafe:${datasetId}`);
        continue;
      }
      const row = byId.get(datasetId);
      const shouldRemove =
        row?.status === "DELETED" || (!row && Boolean(input.removeOrphans));
      if (!shouldRemove) {
        report.skipped.push(`keep:${datasetId}`);
        continue;
      }
      const label = `${accountId}/${datasetId}`;
      if (dryRun) {
        report.wouldRemoveDirs.push(label);
        continue;
      }
      try {
        await rm(dir, { recursive: true, force: true });
        report.removedDirs.push(label);
      } catch (e) {
        report.errors.push(String((e as Error).message || e).slice(0, 120));
      }
    }
  }

  return report;
}

/** Age-based cleanup of empty temp dirs under marketplace root (non-destructive to files with content). */
export function listStaleEmptyDatasetDirs(maxAgeMs: number, now = Date.now()): string[] {
  const root = marketplaceRoot();
  if (!existsSync(root)) return [];
  const stale: string[] = [];
  for (const accountId of readdirSync(root)) {
    if (accountId === "interest" || accountId.includes("..")) continue;
    const accountDir = path.join(root, accountId);
    let st;
    try {
      st = statSync(accountDir);
    } catch {
      continue;
    }
    if (!st.isDirectory()) continue;
    for (const datasetId of readdirSync(accountDir)) {
      if (datasetId.includes("..")) continue;
      const dir = path.join(accountDir, datasetId);
      try {
        const dst = statSync(dir);
        if (!dst.isDirectory()) continue;
        const children = readdirSync(dir);
        if (children.length === 0 && now - dst.mtimeMs > maxAgeMs) {
          if (isSafeRelative(root, dir)) stale.push(dir);
        }
      } catch {
        /* ignore */
      }
    }
  }
  return stale;
}
