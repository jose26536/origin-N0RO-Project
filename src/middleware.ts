import { NextResponse, type NextRequest } from "next/server";
import { canonicalSessionPage } from "@/lib/noro-data/session-origin";
import { updateSession } from "@/lib/supabase/middleware";
import { logRequest } from "@/lib/obs/log";

export async function middleware(request: NextRequest) {
  const canonical = canonicalSessionPage({
    method: request.method, host: request.headers.get("host"),
    pathname: request.nextUrl.pathname, search: request.nextUrl.search,
    accept: request.headers.get("accept"), rsc: request.headers.get("rsc"),
    configured: process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://n0ro.com",
  });
  // Redirect before any auth refresh: host-only Supabase and product cookies stay together.
  if (canonical) return NextResponse.redirect(canonical);

  const requestId =
    request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const started = Date.now();
  const path = request.nextUrl.pathname;
  try {
    const response = await updateSession(request);
    response.headers.set("x-request-id", requestId);
    logRequest({
      requestId,
      method: request.method,
      path,
      durationMs: Date.now() - started,
    });
    return response;
  } catch (error) {
    logRequest({
      requestId,
      method: request.method,
      path,
      durationMs: Date.now() - started,
      error,
    });
    throw error;
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static assets and images.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
