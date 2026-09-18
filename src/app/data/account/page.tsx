"use client";

import { AuthGate } from "@/components/noro-data/AuthGate";
import { useNoroSession } from "@/components/noro-data/session";
import { NdButton } from "@/components/noro-data/ui";

export default function AccountPage() {
  return (
    <AuthGate>
      <AccountInner />
    </AuthGate>
  );
}

function AccountInner() {
  const { snap, signOut } = useNoroSession();
  return (
    <main className="mx-auto max-w-[720px] px-4 py-10 sm:px-6">
      <h1 className="text-[2rem] font-black text-white">Account</h1>
      <p className="mt-3 text-[14px] text-[#9b98a8]">{snap?.account.email}</p>
      <p className="mt-2 text-[13px] text-[#c4c2d0]">
        Session cookie noro_data_sid is httpOnly, SameSite=Lax, path=/, 30 days. Refreshing API, Leads,
        Intelligence or the landing does not require a new login.
      </p>
      <NdButton className="mt-6" variant="secondary" onClick={() => void signOut()}>
        Sign out
      </NdButton>
    </main>
  );
}
