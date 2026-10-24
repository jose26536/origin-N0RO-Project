/** Keep browser pages on one host without sharing session cookies with subdomains. */
export function canonicalSessionPage(input: {
  method: string; host: string | null; pathname: string; search: string;
  accept: string | null; rsc: string | null; configured: string;
}): URL | null {
  if (input.method !== "GET" || !(input.accept?.includes("text/html") || input.rsc === "1")) return null;
  if (!input.host || !["n0ro.com", "www.n0ro.com"].includes(input.host.toLowerCase())) return null;
  if (input.pathname.startsWith("/api/") || input.pathname.startsWith("/_next/") || /\.[a-z0-9]+$/i.test(input.pathname)) return null;
  const page = input.pathname.split("/")[1];
  if (!["", "auth", "data", "verify", "api", "intelligence", "leads", "docs", "dashboard", "companies", "commerce", "resources", "demo", "start", "unsubscribe", "p"].includes(page)) return null;
  let target: URL;
  try { target = new URL(input.configured); } catch { return null; }
  if (target.protocol !== "https:" || target.port || !["n0ro.com", "www.n0ro.com"].includes(target.hostname)) return null;
  if (input.host.toLowerCase() === target.host) return null;
  target.pathname = input.pathname;
  target.search = input.search;
  target.hash = "";
  return target;
}
