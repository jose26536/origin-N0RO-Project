/**
 * Shared env helpers for Supabase clients.
 * Credentials always come from environment variables — never hardcode keys.
 */

type PublicAuthName = "NEXT_PUBLIC_SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_ANON_KEY" | "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY";
/** Next substitutes public literals at build time. Server auth must use runtime Fly config. */
export function publicAuthValue(name: PublicAuthName, browserBuildValue?: string) {
  return typeof window === "undefined" ? process.env[name] : browserBuildValue;
}

export function getSupabaseUrl(): string {
  const url = publicAuthValue("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  if (!url) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL. Set it to your Supabase project URL.",
    );
  }
  return url;
}

export function getSupabaseAnonKey(): string {
  const key =
    publicAuthValue("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim() ||
    publicAuthValue("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)?.trim();
  if (!key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).",
    );
  }
  return key;
}

export function getSupabaseServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY. Required for privileged server operations.",
    );
  }
  return key;
}
