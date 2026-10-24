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
  const [showPassword, setShowPassword] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6">
        <div className="noro-spinner" aria-label="Loading" />
      </div>
    );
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
    void fetch("/api/noro-data/launch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "event",
        kind: "sign_in",
        product: product ?? "workspace",
        accountRef: email,
      }),
    }).catch(() => undefined);
    router.refresh();
    router.push(customerReturnPath(typeof json.redirectTo === "string" ? json.redirectTo : returnTo));
  }

  const marketplaceGate = returnPath === "/data/marketplace" || returnTo.startsWith("/data/marketplace");

  if (marketplaceGate) {
    return (
      <div className="nx-mkt">
        <div className="nx-mkt__auth-shell">
          <div className="nx-mkt__auth-card">
            <header className="nx-mkt__auth-hero">
              <div className="flex items-center gap-2.5">
                <NoroLogoMark size={32} />
                <div className="nx-mkt__brand-mark">N0RO MARKETPLACE</div>
              </div>
              <h1 style={{ margin: "0.85rem 0 0", fontSize: "1.65rem", fontWeight: 650, letterSpacing: "-0.03em" }}>
                {mode === "signup" ? "Create your marketplace access" : "Sign in to the marketplace"}
              </h1>
              <p className="nx-mkt__lede" style={{ marginTop: "0.45rem" }}>
                One identity for gated data products — private import, six-agent pipeline, and
                rights-approved publish. Human review remains mandatory for legal sellability.
              </p>
            </header>

            <div className="nx-mkt__auth-body">
              <div className="nx-mkt__auth-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  className="nx-mkt__auth-tab"
                  role="tab"
                  aria-current={mode === "signin" ? "page" : undefined}
                  onClick={() => setMode("signin")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className="nx-mkt__auth-tab"
                  role="tab"
                  aria-current={mode === "signup" ? "page" : undefined}
                  onClick={() => setMode("signup")}
                >
                  Sign up
                </button>
              </div>

              <a
                href={`/auth/google?next=${encodeURIComponent(returnTo)}`}
                className="nx-mkt__btn nx-mkt__btn--secondary"
                style={{ width: "100%", textDecoration: "none", justifyContent: "center" }}
              >
                Continue with Google
              </a>
              <p className="nx-mkt__lede" style={{ marginTop: "0.85rem", textAlign: "center", fontSize: "12.5px" }}>
                or use work email and password
              </p>
              <form
                className="nx-mkt__fields"
                style={{ marginTop: "1rem" }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <label className="nx-mkt__field">
                  <span>Work email</span>
                  <input
                    className="nx-mkt__input"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                  />
                </label>
                <label className="nx-mkt__field">
                  <span>Password (8+ characters)</span>
                  <div className="nx-mkt__password">
                    <input
                      className="nx-mkt__input"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                    />
                    <button
                      type="button"
                      className="nx-mkt__password-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </label>
                {mode === "signup" ? (
                  <p className="nx-mkt__lede" style={{ fontSize: "12px", marginTop: "-0.25rem" }}>
                    After sign-up you will choose buyer or seller and complete a short marketplace
                    profile — no long registration form.
                  </p>
                ) : null}
                {error ? (
                  <p className="nx-mkt__banner nx-mkt__banner--err" role="alert">
                    {error}
                  </p>
                ) : null}
                <div className="nx-mkt__actions">
                  <button
                    type="submit"
                    className="nx-mkt__btn nx-mkt__btn--primary"
                    style={{ width: "100%" }}
                    disabled={busy}
                  >
                    {mode === "signup" ? "Create account" : "Enter marketplace"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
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
          <div className="relative">
            <NdInput
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (8+ characters)"
            />
            <button
              type="button"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-medium text-[#9b98a8] hover:text-[#F8F9FB]"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {error ? <p className="text-sm text-[#ff5c7a]">{error}</p> : null}
          <NdButton type="submit" disabled={busy} className="w-full">
            {mode === "signup" ? "Start free" : "Enter workspace"}
          </NdButton>
        </div>
      </form>
    </div>
  );
}
