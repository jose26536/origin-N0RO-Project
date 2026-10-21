import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

export function checkpointDir() {
  return process.env.REGISTRY_CHECKPOINT_DIR || resolve("/tmp/noro-registry-checkpoints");
}

export function checkpointFile(name) {
  return resolve(checkpointDir(), name);
}

export function writeCheckpoint(name, meta) {
  mkdirSync(checkpointDir(), { recursive: true });
  writeFileSync(checkpointFile(name), JSON.stringify(meta, null, 2));
}

export function readCheckpoint(name) {
  const p = checkpointFile(name);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

/**
 * Resume offset when prior checkpoint matches sha256 and is incomplete.
 */
export function resumeProcessed(name, sha256) {
  const prev = readCheckpoint(name);
  if (!prev) return 0;
  if (prev.sha256 !== sha256) return 0;
  if (prev.done) return 0;
  const n = Number(prev.processed);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
