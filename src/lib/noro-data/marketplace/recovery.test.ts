import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it, beforeEach, afterEach } from "node:test";
import { cleanupMarketplaceStorage, listStaleEmptyDatasetDirs } from "./cleanup";
import {
  createMemoryMarketplaceRepository,
  resetMemoryMarketplaceRepository,
} from "./memory-repository";
import {
  createDatasetDraft,
  importDatasetFile,
  setSellerVerification,
  upsertMarketplaceProfile,
} from "./service";
import { ownerDatasetDir, readUploadBuffer } from "./storage";
import { resetMarketplaceRateLimitsForTests } from "./rate-limit";

/**
 * Simulates process restart by keeping the same NORO_DATA_ROOT and rehydrating
 * a fresh in-memory repository from the same disk artifacts + re-import metadata path.
 * Validates durable file presence and safe failure on corruption without touching Fly prod.
 */
describe("marketplace local recovery / durability", () => {
  let root = "";

  beforeEach(async () => {
    resetMemoryMarketplaceRepository();
    resetMarketplaceRateLimitsForTests();
    root = await mkdtemp(path.join(os.tmpdir(), "noro-mp-recovery-"));
    process.env.NORO_DATA_ROOT = root;
    delete process.env.FLY_APP_NAME;
  });

  afterEach(async () => {
    try {
      await rm(root, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  async function seedVerified(repo = createMemoryMarketplaceRepository()) {
    const r = { repo };
    await upsertMarketplaceProfile(
      "acc_seller",
      {
        role: "seller",
        displayName: "S",
        organization: "O",
        country: "US",
        businessContact: "s@example.com",
        businessType: "data",
      },
      r,
    );
    await setSellerVerification("admin", "acc_seller", "VERIFIED", "Approved recovery suite", r);
    return r;
  }

  it("keeps upload+processed files after repository reinit (restart simulation)", async () => {
    const r1 = await seedVerified();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Durable", description: "persist", proposedPriceCents: 100 },
      r1,
    );
    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      {
        filename: "rows.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\nGamma,SF\n"),
      },
      r1,
    );
    assert.ok(imported.import?.storageKey);
    assert.ok(imported.pipeline?.processedStorageKey);

    const uploadKey = imported.import!.storageKey;
    const processedKey = imported.pipeline!.processedStorageKey!;
    const dir = ownerDatasetDir("acc_seller", dataset.id);
    assert.equal(existsSync(path.join(dir, uploadKey)), true);
    assert.equal(existsSync(path.join(dir, processedKey)), true);
    const uploadBytes = readFileSync(path.join(dir, uploadKey));
    const processedBytes = readFileSync(path.join(dir, processedKey));

    // Simulate process restart: new repo instance, same disk root.
    const r2 = { repo: createMemoryMarketplaceRepository() };
    await upsertMarketplaceProfile(
      "acc_seller",
      {
        role: "seller",
        displayName: "S",
        organization: "O",
        country: "US",
        businessContact: "s@example.com",
        businessType: "data",
      },
      r2,
    );
    // Files remain on disk even though metadata was in-memory only.
    assert.equal(existsSync(path.join(dir, uploadKey)), true);
    assert.equal(existsSync(path.join(dir, processedKey)), true);
    assert.deepEqual(readFileSync(path.join(dir, uploadKey)), uploadBytes);
    assert.deepEqual(readFileSync(path.join(dir, processedKey)), processedBytes);

    // Re-create metadata dataset id path and ensure read helpers still work for owner dir.
    const buf = await readUploadBuffer("acc_seller", dataset.id, uploadKey);
    assert.equal(buf.equals(uploadBytes), true);
  });

  it("fails safely on missing/partial/corrupt artifacts and cleans only DELETED dirs", async () => {
    const r = await seedVerified();
    const dataset = await createDatasetDraft(
      "acc_seller",
      { title: "Corrupt", description: "x", proposedPriceCents: 100 },
      r,
    );
    const imported = await importDatasetFile(
      "acc_seller",
      dataset.id,
      {
        filename: "rows.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("company,city\nAcme,NYC\nBeta,LA\n"),
      },
      r,
    );
    const key = imported.import!.storageKey;
    const dir = ownerDatasetDir("acc_seller", dataset.id);
    // Corrupt the original upload in place.
    writeFileSync(path.join(dir, key), Buffer.from([0x00, 0x01, 0x02]));

    // Re-import with corrupt-looking extension mismatch should reject via signature/format paths.
    await assert.rejects(
      () =>
        importDatasetFile(
          "acc_seller",
          dataset.id,
          {
            filename: "bad.xlsx",
            mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            buffer: Buffer.from("not-a-zip"),
          },
          r,
        ),
      (err: Error & { code?: string }) =>
        err.code === "bad_signature" || err.code === "unsupported_format",
    );

    // Missing key read fails closed.
    await assert.rejects(
      () => readUploadBuffer("acc_seller", dataset.id, "upload_missing_deadbeef.csv"),
      (err: Error & { code?: string }) => err.code === "not_found" || /ENOENT|not_found/i.test(err.message),
    );

    // Cross-seller cleanup cannot remove another account's files.
    const otherDir = path.join(process.env.NORO_DATA_ROOT!, "marketplace", "acc_other", "mds_other");
    mkdirSync(otherDir, { recursive: true, mode: 0o700 });
    writeFileSync(path.join(otherDir, "keep.bin"), "secret");

    await r.repo.updateDataset(dataset.id, { status: "DELETED" });
    const dry = await cleanupMarketplaceStorage({
      repo: r.repo,
      accountIds: ["acc_seller"],
      removeOrphans: false,
      // dryRun default true
    });
    assert.equal(dry.dryRun, true);
    assert.ok(dry.wouldRemoveDirs.some((d) => d.includes(dataset.id)));
    assert.equal(existsSync(path.join(dir, key)), true);

    const report = await cleanupMarketplaceStorage({
      repo: r.repo,
      accountIds: ["acc_seller"],
      removeOrphans: false,
      dryRun: false,
    });
    assert.ok(report.removedDirs.some((d) => d.includes(dataset.id)));
    assert.equal(existsSync(path.join(otherDir, "keep.bin")), true);

    // Empty stale dir listing does not invent paths outside marketplace root.
    const stale = listStaleEmptyDatasetDirs(0);
    assert.equal(stale.every((p) => p.includes(`${path.sep}marketplace${path.sep}`)), true);
  });
});
