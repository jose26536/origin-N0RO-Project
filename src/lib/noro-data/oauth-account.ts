import type { User } from "@supabase/supabase-js";
import type { NoroDataStore } from "./store";

/** Only a server-verified, confirmed Google identity may link by normalized email. */
export async function verifiedSupabaseAccount(store: NoroDataStore, user: User, onCreate: () => Promise<void> = async () => {}) {
  if (!user.email || !user.email_confirmed_at || !user.id) throw new Error("identity_unverified");
  const email = user.email.trim().toLowerCase();
  // The verified subject remains bound even if its email changes later.
  if (!await store.findAccountByEmail(email)) await onCreate();
  return store.linkVerifiedIdentity(user.id, email);
}

export async function googleCustomerAccountResult(store: NoroDataStore, user: User, onCreate?: () => Promise<void>) {
  if (!user.identities?.some(identity => identity.provider === "google") || !user.email || !user.email_confirmed_at) throw new Error("google_identity_unverified");
  return verifiedSupabaseAccount(store, user, onCreate);
}
export async function googleCustomerAccount(store: NoroDataStore, user: User) {
  return (await googleCustomerAccountResult(store, user)).account;
}
