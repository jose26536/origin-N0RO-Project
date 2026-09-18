/**
 * Prisma URL helpers. Never log the returned URL — it contains the DB password.
 */

function hasQueryParam(url: string, key: string): boolean {
  const q = url.split("?")[1] ?? "";
  return q.split("&").some((part) => part === key || part.startsWith(`${key}=`));
}

function appendQueryParam(url: string, key: string, value: string): string {
  if (hasQueryParam(url, key)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${key}=${value}`;
}

export function stripWrappingQuotes(value: string): string {
  const v = value.trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1).trim();
  }
  return v;
}

/**
 * Parse host:port from a postgres URL without `new URL()` (passwords break it).
 * Uses the last `@` so an unescaped `@` in the password still yields a host candidate.
 */
export function extractHostPort(url: string): string | null {
  const bare = url.replace(/^postgresql?:\/\//i, "");
  const at = bare.lastIndexOf("@");
  if (at < 0) return null;
  const afterAt = bare.slice(at + 1);
  const hostPort = afterAt.split(/[/?]/)[0] ?? "";
  return hostPort || null;
}

const POOLER_HOST = "aws-0-eu-west-1.pooler.supabase.com";
const POOLER_PORT = "6543";

/**
 * Rewrite Supabase IPv6-only direct host `db.<ref>.supabase.co:5432`
 * to the IPv4 transaction pooler. Username becomes `postgres.<ref>` when it
 * was the project `postgres` role.
 */
export function rewriteSupabaseDirectToPooler(url: string): string {
  const hostPort = extractHostPort(url);
  if (!hostPort) return url;
  const match = hostPort.match(/^db\.([a-z0-9]+)\.supabase\.co:5432$/i);
  if (!match) return url;
  const ref = match[1]!;
  const scheme = url.match(/^postgres(?:ql)?:\/\//i)?.[0] ?? "postgresql://";
  const bare = url.replace(/^postgresql?:\/\//i, "");
  const at = bare.lastIndexOf("@");
  const userinfo = bare.slice(0, at);
  const after = bare.slice(at + 1);
  const rest = after.slice(hostPort.length);
  const colon = userinfo.indexOf(":");
  const user = colon >= 0 ? userinfo.slice(0, colon) : userinfo;
  const passAndRest = colon >= 0 ? userinfo.slice(colon) : "";
  const nextUser = user.includes(".") ? user : `${user}.${ref}`;
  return `${scheme}${nextUser}${passAndRest}@${POOLER_HOST}:${POOLER_PORT}${rest}`;
}

export function isSupabasePoolerUrl(url: string): boolean {
  return (
    /pooler\.supabase\.com:6543/i.test(url) ||
    /supabase\.co:6543/i.test(url) ||
    /:6543(\/|\?|$)/.test(url)
  );
}

export function assertDatabaseUrlSane(url: string): void {
  if (!/^postgresql?:\/\//i.test(url)) {
    throw new Error(
      "DATABASE_URL must start with postgresql:// — paste the full URI from Supabase → Database → Connect.",
    );
  }

  const hostPort = extractHostPort(url);
  if (!hostPort) {
    throw new Error(
      "DATABASE_URL is missing host. Expected …@HOST:PORT/postgres. " +
        "If your password contains @ # ! etc., percent-encode it (e.g. @ → %40, ! → %21).",
    );
  }

  const host = hostPort.split(":")[0] ?? "";
  const looksLikeSupabase =
    /\.supabase\.co$/i.test(host) ||
    /\.pooler\.supabase\.com$/i.test(host) ||
    host === "localhost" ||
    host === "127.0.0.1";

  if (!looksLikeSupabase || /!/.test(host) || !host.includes(".")) {
    throw new Error(
      `DATABASE_URL host looks invalid ("${hostPort}"). ` +
        "This usually means the database password has special characters (@, !, #, %) that were not percent-encoded, " +
        "so Prisma parsed part of the password as the hostname. " +
        "Fix: Supabase → Database → Connect → copy Transaction pooler URI, or encode the password with encodeURIComponent. " +
        "Example: password 2026!Supabase → 2026%21Supabase",
    );
  }

  if (
    process.env.VERCEL &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    /^db\.[a-z0-9]+\.supabase\.co:5432$/i.test(hostPort)
  ) {
    throw new Error(
      "DATABASE_URL uses Supabase direct host :5432 (unreachable from Vercel / IPv6). " +
        "Use the Transaction pooler URI (*.pooler.supabase.com:6543) instead.",
    );
  }
}

/**
 * Normalize DATABASE_URL for Prisma. Rewrites IPv6-only Supabase direct
 * hosts to the IPv4 transaction pooler so Cloud Agent / Fly / Vercel can connect.
 */
export function normalizePrismaDatabaseUrl(url: string): string {
  let next = stripWrappingQuotes(url);
  next = rewriteSupabaseDirectToPooler(next);
  assertDatabaseUrlSane(next);

  if (isSupabasePoolerUrl(next)) {
    next = appendQueryParam(next, "pgbouncer", "true");
    next = appendQueryParam(next, "connection_limit", "1");
  }

  return next;
}
