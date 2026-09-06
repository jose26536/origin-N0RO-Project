import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { logRequest } from "@/lib/obs/log";

export async function middleware(request: NextRequest) {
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
