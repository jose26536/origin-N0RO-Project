/** Same-site billing POSTs must work through Fly's public HTTPS proxy. */
export function billingOriginAllowed(request: { headers: Headers; nextUrl: { origin: string; protocol: string } }) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  if (origin === "https://n0ro.com" || origin === "https://www.n0ro.com") return true;
  if (origin === request.nextUrl.origin) return true;
  const host = request.headers.get("host");
  return Boolean(host && origin === `${request.nextUrl.protocol}//${host}`);
}
