/**
 * Short-lived signed download grants for entitled buyers.
 * Token format: base64url(payload).base64url(hmac)
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export type DownloadGrantPayload = {
  v: 1;
  buyerAccountId: string;
  datasetId: string;
  format: "csv" | "json";
  exp: number; // unix seconds
  jti: string;
};

function b64url(buf: Buffer | string): string {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, "utf8");
  return b.toString("base64url");
}

function fromB64url(s: string): Buffer {
  return Buffer.from(s, "base64url");
}

export function marketplaceDownloadSecret(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.NORO_MARKETPLACE_DOWNLOAD_SECRET?.trim() ||
    env.NORO_AUTH_SECRET?.trim() ||
    env.SESSION_SECRET?.trim() ||
    "noro-marketplace-download-dev-only"
  );
}

export function signDownloadGrant(
  payload: DownloadGrantPayload,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac("sha256", marketplaceDownloadSecret(env)).update(body).digest();
  return `${body}.${b64url(sig)}`;
}

export function verifyDownloadGrant(
  token: string,
  env: NodeJS.ProcessEnv = process.env,
  nowSec = Math.floor(Date.now() / 1000),
): { ok: true; payload: DownloadGrantPayload } | { ok: false; code: string } {
  const [body, sig] = token.split(".");
  if (!body || !sig) return { ok: false, code: "invalid_grant" };
  const expected = createHmac("sha256", marketplaceDownloadSecret(env)).update(body).digest();
  const got = fromB64url(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) {
    return { ok: false, code: "invalid_grant" };
  }
  let payload: DownloadGrantPayload;
  try {
    payload = JSON.parse(fromB64url(body).toString("utf8")) as DownloadGrantPayload;
  } catch {
    return { ok: false, code: "invalid_grant" };
  }
  if (payload.v !== 1 || !payload.buyerAccountId || !payload.datasetId || !payload.exp) {
    return { ok: false, code: "invalid_grant" };
  }
  if (payload.exp < nowSec) return { ok: false, code: "grant_expired" };
  if (payload.format !== "csv" && payload.format !== "json") {
    return { ok: false, code: "invalid_grant" };
  }
  return { ok: true, payload };
}

export function issueDownloadGrant(input: {
  buyerAccountId: string;
  datasetId: string;
  format?: "csv" | "json";
  ttlSec?: number;
  jti?: string;
  env?: NodeJS.ProcessEnv;
}): { token: string; expiresAt: string; ttlSec: number } {
  const ttlSec = Math.min(Math.max(input.ttlSec ?? 300, 30), 3600);
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const token = signDownloadGrant(
    {
      v: 1,
      buyerAccountId: input.buyerAccountId,
      datasetId: input.datasetId,
      format: input.format === "json" ? "json" : "csv",
      exp,
      jti: input.jti || `dg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
    },
    input.env,
  );
  return { token, expiresAt: new Date(exp * 1000).toISOString(), ttlSec };
}
