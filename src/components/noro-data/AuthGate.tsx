"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
import { NdButton, NdInput } from "./ui";
import { useNoroSession } from "./session";

export function AuthGate({
  product,
  children,
}: {
  product?: NoroProductId;
  children: React.ReactNode;
}) {
  const { snap, post, loading } = useNoroSession();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) {
    return <p className="px-6 py-16 text-[13px] text-[#9b98a8]">Checking session…</p>;
  }
  if (snap) return <>{children}</>;

  const spec = product ? PRODUCT_ROUTE_MAP[product] : null;

  async function submit() {
    setBusy(true);
    setError(null);
    const json = await post({ action: mode, email, password, product });
    setBusy(false);
    if (!json.ok) {
      setError(String(json.error ?? "Could not authenticate"));
      return;
    }
    router.refresh();
    if (product) router.push(PRODUCT_ROUTE_MAP[product].href);
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
      <div>
        <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--noro-accent)]">
          {spec?.name ?? "NORO"}
        </p>
        <h1 className="mt-2 text-[2rem] font-black tracking-tight text-white sm:text-[2.5rem]">
          {mode === "signup" ? "Create your NORO account" : "Welcome back"}
        </h1>
        <p className="mt-3 max-w-md text-[14px] leading-relaxed text-[#9b98a8]">
          One identity for API, Leads and Intelligence. Same company graph. Session stays until you
          sign out.
        </p>
        <p className="mt-4 text-[13px] text-[#6b7280]">
          Or{" "}
          <a href="/demo" className="text-[#c4b5fd] underline-offset-2 hover:underline">
            try the interactive DEMO
          </a>{" "}
          without an account.
        </p>
      </div>
      <form
        className="rounded-2xl border border-white/10 bg-[#0e1118] p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex gap-3 text-[13px]">
          <button type="button" className={mode === "signin" ? "text-white" : "text-[#6b7280]"} onClick={() => setMode("signin")}>
            Sign in
          </button>
          <button type="button" className={mode === "signup" ? "text-white" : "text-[#6b7280]"} onClick={() => setMode("signup")}>
            Create account
          </button>
        </div>
        <div className="mt-5 space-y-3">
          <NdInput type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          <NdInput
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ characters)"
          />
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <NdButton type="submit" disabled={busy} className="w-full">
            {mode === "signup" ? "Create account" : "Sign in"}
          </NdButton>
        </div>
      </form>
    </div>
  );
}
