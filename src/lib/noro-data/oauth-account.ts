import type { User } from "@supabase/supabase-js";
import type { NoroDataStore } from "./store";

/** Only a server-verified, confirmed Google identity may link by normalized email. */
export async function googleCustomerAccount(store: NoroDataStore, user: User) {
  if (!user.email || !user.email_confirmed_at || !user.identities?.some(identity => identity.provider === "google")) throw new Error("google_identity_unverified");
  const email = user.email.trim().toLowerCase();
  const existing = await store.findAccountByEmail(email);
  if (existing) return existing;
  try { return await store.createAccount(email, { external: true }); }
  catch (error) {
    // The database's unique email constraint also protects simultaneous callbacks.
    const concurrent = await store.findAccountByEmail(email);
    if (concurrent) return concurrent;
    throw error;
  }
}
