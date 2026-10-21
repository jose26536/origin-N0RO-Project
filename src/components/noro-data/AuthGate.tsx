"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
import { NoroLogoMark } from "@/app/(marketing)/_components/noro-logo";
import { AiNativeBadge } from "./AiNativeBadge";
import { NdButton, NdInput } from "./ui";
import { useNoroSession } from "./session";

export function AuthGate({
  product,
  returnPath,
  children,
}: {
  product?: NoroProductId;
  /** Explicit post-auth destination when pathname/query are missing (e.g. marketplace). */
  returnPath?: string;
  children: React.ReactNode;
}) {
  const { snap, post, loading, sessionUnavailable, refresh } = useNoroSession();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fallback = customerReturnPath(
    returnPath ?? (product ? PRODUCT_ROUTE_MAP[product].href : null),
    product ? PRODUCT_ROUTE_MAP[product].href : "/dashboard",
  );
  const here = pathname
    ? `${pathname}${searchParams.size ? `?${searchParams.toString()}` : ""}`
    : null;
  const returnTo = customerReturnPath(
    searchParams.get("returnTo") ?? searchParams.get("next") ?? here,
    fallback,
  );
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) {
    return <p className="px-6 py-16 text-[13px] text-[#9b98a8]">Checking session…</p>;
  }
  if (sessionUnavailable) return <div className="px-6 py-16"><p className="text-[13px] text-[#9b98a8]" role="status">Your session could not be checked. Retry without signing in again.</p><NdButton className="mt-4" variant="secondary" onClick={() => void refresh()}>Retry session</NdButton></div>;
  if (snap) return <>{children}</>;

  const spec = product ? PRODUCT_ROUTE_MAP[product] : null;

  async function submit() {
    setBusy(true);
    setError(null);
    const json = await post({ action: mode, email, password, product, returnTo });
    setBusy(false);
    if (!json.ok) {
      setError(String(json.error ?? "Could not authenticate"));
      return;
    }
    router.refresh();
    router.push(customerReturnPath(typeof json.redirectTo === "string" ? json.redirectTo : returnTo));
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-12">
      <div className="noro-dash-hero">
        <div className="relative z-[1] flex flex-wrap items-center gap-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl border"
            style={{
              borderColor: `${spec?.accent ?? "#7C5CFF"}44`,
              background: `linear-gradient(145deg, ${spec?.accent ?? "#7C5CFF"}22, rgba(5,6,9,0.92))`,
            }}
          >
            <NoroLogoMark size={32} />
          </div>
          <span className="text-[16px] font-bold tracking-[-0.03em] text-[#F8F9FB]">NORO</span>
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

      <p className="mt-4 text-sm text-[#A8AABC]">Create your account, then choose a card-required 2-day trial: $0 today, followed by automatic monthly billing unless you cancel before trial end.</p>
      <p className="mt-4 text-[13px] text-[#6E7281]">
        Or{" "}
        <a href="/demo" className="text-[#7C5CFF] underline-offset-2 hover:underline">
          try the interactive DEMO
        </a>{" "}
        without an account.
      </p>

      <a href={`/auth/google?next=${encodeURIComponent(returnTo)}`} className="noro-btn noro-btn-secondary mt-6 w-full">Continue with Google</a>
      <p className="mt-3 text-center text-sm text-[#6E7281]">or use email and password</p>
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
