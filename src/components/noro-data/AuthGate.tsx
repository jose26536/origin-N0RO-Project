"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
import { NoroLogoMark } from "@/app/(marketing)/_components/noro-logo";
import { AiNativeBadge } from "./AiNativeBadge";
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
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6">
        <div className="noro-spinner" aria-label="Loading" />
      </div>
    );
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
    <div className="mx-auto max-w-xl px-5 py-12">
      <div className="noro-dash-hero">
        <div className="relative z-[1] flex items-center gap-3">
          <NoroLogoMark size={40} />
          <AiNativeBadge />
        </div>
        <p className="noro-caption relative z-[1] mt-5" style={{ color: spec?.accent ?? "#7C5CFF" }}>
          {spec?.name ?? "NORO"}
        </p>
        <h1 className="noro-type-h1 relative z-[1] mt-2 text-[1.85rem] sm:text-[2.15rem]">
          {mode === "signup" ? "Enter the command center" : "Welcome back"}
        </h1>
        <p className="noro-type-body-l relative z-[1] mt-2 text-[0.95rem]">
          {spec?.subtitle ??
            "One identity for Verify, API, Intelligence, and Leads. Same evidence graph."}
        </p>
      </div>

      <p className="mt-4 text-[13px] text-[#6E7281]">
        Or{" "}
        <a href="/demo" className="text-[#7C5CFF] underline-offset-2 hover:underline">
          try the interactive DEMO
        </a>{" "}
        without an account.
      </p>

      <form
        className="noro-card mt-6 p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex gap-4 text-[13px]">
          <button
            type="button"
            className={mode === "signin" ? "font-semibold text-white" : "text-[#6E7281]"}
            onClick={() => setMode("signin")}
          >
            Sign in
          </button>
          <button
            type="button"
            className={mode === "signup" ? "font-semibold text-white" : "text-[#6E7281]"}
            onClick={() => setMode("signup")}
          >
            Create account
          </button>
        </div>
        <div className="mt-5 space-y-3">
          <NdInput
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
          />
          <NdInput
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ characters)"
          />
          {error ? <p className="text-sm text-[#ff5c7a]">{error}</p> : null}
          <NdButton type="submit" disabled={busy} className="w-full">
            {mode === "signup" ? "Start free" : "Enter workspace"}
          </NdButton>
        </div>
      </form>
    </div>
  );
}
