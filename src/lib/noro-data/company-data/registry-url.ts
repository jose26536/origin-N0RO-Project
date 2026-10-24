/**
 * Registry DB URL policy.
 * Default: loopback only (127.0.0.1 / localhost / ::1).
 * Opt-in private Fly network: set NORO_REGISTRY_ALLOW_PRIVATE_NETWORK=1
 *   and use *.internal / *.flycast / fdaa: IPv6 hosts only.
 * Never log the full URL (may contain credentials).
 */

export type RegistryUrlGate =
  | { ok: true; url: string; network: "loopback" | "private_fly" }
  | { ok: false; reason: string };

function privateNetworkAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.NORO_REGISTRY_ALLOW_PRIVATE_NETWORK ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

function isLoopbackHost(host: string): boolean {
  return ["127.0.0.1", "localhost", "::1"].includes(host);
}

/** Fly private DNS / 6PN — never public internet hostnames. */
function isPrivateFlyHost(host: string): boolean {
  if (host.endsWith(".internal") || host.endsWith(".flycast")) return true;
  // Fly 6PN addresses are in fdaa::/16
  if (host.startsWith("fdaa:")) return true;
  return false;
}

export function assertLoopbackRegistryUrl(raw: string | undefined | null): {
  ok: true;
  url: string;
} | {
  ok: false;
  reason: string;
} {
  const gate = assertRegistryDatabaseUrl(raw, { allowPrivateNetwork: false });
  if (!gate.ok) return gate;
  return { ok: true, url: gate.url };
}

/**
 * Production-ready gate: loopback by default; private Fly hosts only when
 * NORO_REGISTRY_ALLOW_PRIVATE_NETWORK is explicitly enabled.
 */
export function assertRegistryDatabaseUrl(
  raw: string | undefined | null,
  opts?: { allowPrivateNetwork?: boolean; env?: NodeJS.ProcessEnv },
): RegistryUrlGate {
  const env = opts?.env ?? process.env;
  const allowPrivate =
    opts?.allowPrivateNetwork !== undefined
      ? opts.allowPrivateNetwork
      : privateNetworkAllowed(env);

  const url = (raw ?? "").trim();
  if (!url) return { ok: false, reason: "NORO_REGISTRY_DATABASE_URL unset" };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "invalid_registry_database_url" };
  }
  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) {
    return { ok: false, reason: "registry_url_must_be_postgres" };
  }
  const host = (parsed.hostname || "").toLowerCase();
  if (isLoopbackHost(host)) {
    return { ok: true, url, network: "loopback" };
  }
  if (allowPrivate && isPrivateFlyHost(host)) {
    return { ok: true, url, network: "private_fly" };
  }
  if (!allowPrivate && isPrivateFlyHost(host)) {
    return {
      ok: false,
      reason: "registry_url_private_network_disabled",
    };
  }
  return { ok: false, reason: "registry_url_must_be_loopback" };
}

export function registryUrlRedactedSummary(raw: string | undefined | null): string {
  const gate = assertRegistryDatabaseUrl(raw);
  if (!gate.ok) return gate.reason;
  try {
    const u = new URL(gate.url);
    return `postgres://***@${u.hostname}:${u.port || "5432"}${u.pathname} (${gate.network})`;
  } catch {
    return "postgres://***";
  }
}

/**
 * Licence IDs cleared for commercial API responses.
 * Default: NY Open NY + SEC public. FL informational stays excluded until counsel clears.
 * Override with NORO_REGISTRY_PUBLIC_LICENCE_IDS=id1,id2 (empty string = no filter).
 */
export function publicRegistryLicenceIds(env: NodeJS.ProcessEnv = process.env): string[] | null {
  if (Object.prototype.hasOwnProperty.call(env, "NORO_REGISTRY_PUBLIC_LICENCE_IDS")) {
    const raw = (env.NORO_REGISTRY_PUBLIC_LICENCE_IDS ?? "").trim();
    if (!raw) return null; // explicit empty = expose all imported rows (still private DB)
    return raw.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return ["us-ny-open-ny", "us-sec-edgar-public"];
}
