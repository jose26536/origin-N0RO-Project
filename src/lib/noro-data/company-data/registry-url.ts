/**
 * Registry DB may only be a loopback Postgres DSN.
 * Never log the full URL (may contain credentials).
 */
export function assertLoopbackRegistryUrl(raw: string | undefined | null): {
  ok: true;
  url: string;
} | {
  ok: false;
  reason: string;
} {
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
  if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
    return { ok: false, reason: "registry_url_must_be_loopback" };
  }
  return { ok: true, url };
}

export function registryUrlRedactedSummary(raw: string | undefined | null): string {
  const gate = assertLoopbackRegistryUrl(raw);
  if (!gate.ok) return gate.reason;
  try {
    const u = new URL(gate.url);
    return `postgres://***@${u.hostname}:${u.port || "5432"}${u.pathname}`;
  } catch {
    return "postgres://***";
  }
}
