/** Keep customer auth redirects on NORO, including the requested product/query. */
export function customerReturnPath(value: string | null | undefined, fallback = "/dashboard") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020]/.test(value)) return fallback;
  try {
    const url = new URL(value, "https://n0ro.com");
    if (url.origin !== "https://n0ro.com" || !/^\/(?:data(?:\/|$)|verify(?:\/|$)|dashboard(?:\/|$))/.test(url.pathname)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return fallback; }
}
