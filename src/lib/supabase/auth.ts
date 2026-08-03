import type { User, Session } from "@supabase/supabase-js";
import { createClient } from "./server";

export type AuthResult = {
  user: User | null;
  session: Session | null;
  error: Error | null;
};

/**
 * Auth helpers for the App Router (server-side).
 * Prefer getUser() for authorization — never trust client-only session alone.
 */
export async function getUser(): Promise<{
  user: User | null;
  error: Error | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return {
    user: data.user ?? null,
    error: error ? new Error(error.message) : null,
  };
}

export async function getSession(): Promise<{
  session: Session | null;
  error: Error | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getSession();
  return {
    session: data.session ?? null,
    error: error ? new Error(error.message) : null,
  };
}

export async function getAuth(): Promise<AuthResult> {
  const supabase = await createClient();
  const [{ data: userData, error: userError }, { data: sessionData, error: sessionError }] =
    await Promise.all([supabase.auth.getUser(), supabase.auth.getSession()]);

  const err = userError ?? sessionError;
  return {
    user: userData.user ?? null,
    session: sessionData.session ?? null,
    error: err ? new Error(err.message) : null,
  };
}

export async function signOut(): Promise<{ error: Error | null }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  return { error: error ? new Error(error.message) : null };
}
