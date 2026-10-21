import { statfsSync } from "node:fs";

/**
 * Ensure the filesystem holding `path` has at least `minFreeBytes` free.
 * Returns { ok, freeBytes, totalBytes, path } or throws when unavailable.
 */
export function checkDiskSpace(path, minFreeBytes) {
  const st = statfsSync(path);
  const freeBytes = Number(st.bavail) * Number(st.bsize);
  const totalBytes = Number(st.blocks) * Number(st.bsize);
  return {
    ok: freeBytes >= minFreeBytes,
    freeBytes,
    totalBytes,
    path,
    minFreeBytes,
  };
}

export function assertDiskSpace(path, minFreeBytes) {
  const result = checkDiskSpace(path, minFreeBytes);
  if (!result.ok) {
    const freeGb = (result.freeBytes / 1e9).toFixed(2);
    const needGb = (minFreeBytes / 1e9).toFixed(2);
    throw new Error(
      `Insufficient disk space under ${path}: ${freeGb} GB free, need ≥ ${needGb} GB`,
    );
  }
  return result;
}

/** Default headroom: FL extract historically ~18 GB + DB growth; NY alone needs ~2 GB free. */
export function defaultMinFreeBytes(source) {
  if (source === "fl") return 25 * 1024 ** 3;
  if (source === "ny") return 3 * 1024 ** 3;
  return 512 * 1024 ** 2;
}
