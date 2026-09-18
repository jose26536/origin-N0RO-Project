import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./types";

/**
 * Middleware auth client — refreshes the Supabase session on each matched request.
 * Call from the root Next.js middleware entrypoint.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !anonKey) {
    console.warn(
      "[supabase] NEXT_PUBLIC_SUPABASE_URL / ANON_KEY missing — skipping session refresh.",
    );
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // Refresh session — do not remove. Required for Server Components.
  await supabase.auth.getUser();

  const noroSid = request.cookies.get("noro_data_sid");
  const consolePost =
    request.method === "POST" && request.nextUrl.pathname === "/api/noro-data/console";
  // Console POST owns noro_data_sid (signup / signin / signout). Re-attaching the
  // inbound cookie here would undo logout by emitting a second Set-Cookie.
  if (noroSid?.value && !consolePost && !supabaseResponse.cookies.get("noro_data_sid")) {
    supabaseResponse.cookies.set("noro_data_sid", noroSid.value, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ?? false,
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return supabaseResponse;
}
