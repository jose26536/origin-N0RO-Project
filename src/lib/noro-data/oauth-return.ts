import { sessionCookieSecure } from "./account-auth";

/** Short-lived cookie so Google OAuth still returns to the product when `next` is stripped. */
export const OAUTH_NEXT_COOKIE = "noro_oauth_next";

/** Keep customer auth redirects on NORO, including the requested product/query. */
export function customerReturnPath(value: string | null | undefined, fallback = "/dashboard") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020]/.test(value)) return fallback;
  try {
    const url = new URL(value, "https://n0ro.com");
    if (url.origin !== "https://n0ro.com" || !/^\/(?:data(?:\/|$)|verify(?:\/|$)|dashboard(?:\/|$))/.test(url.pathname)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/** Prefer query `next`, then the oauth cookie, then a safe fallback. */
export function resolveOAuthReturnPath(
  queryNext: string | null | undefined,
  cookieNext: string | null | undefined,
  fallback = "/dashboard",
) {
  const fromQuery = customerReturnPath(queryNext, "");
  if (fromQuery) return fromQuery;
  const fromCookie = customerReturnPath(cookieNext, "");
  if (fromCookie) return fromCookie;
  return fallback;
}

export function oauthReturnCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: sessionCookieSecure(),
    maxAge: 60 * 10,
  };
}
