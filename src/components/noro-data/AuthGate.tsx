"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";
import type { NoroProductId } from "@/lib/noro-data/types";
import { PRODUCT_ROUTE_MAP } from "@/lib/noro-data/architecture";
import { Check, Eye, EyeOff } from "lucide-react";
import { productKeyFromPath, productNavByKey } from "@/lib/noro-data/product-nav";
import { N0roMark, ProductIcon } from "@/components/n0ro/brand";
import { NdButton } from "./ui";
import { useNoroSession } from "./session";

export function AuthGate({
  product,
  returnPath,
  children,
}: {
  product?: NoroProductId;
  /** Explicit post-auth destination when pathname/query are missing. */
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
      <div className="grid gap-3 py-6" aria-label="Loading" role="status">
        <span className="n-skel h-10 w-full max-w-md" />
        <span className="n-skel h-40 w-full" />
        <span className="n-skel h-24 w-full" />
      </div>
    );
  }
  if (sessionUnavailable) {
    return (
      <div className="n-notice n-notice--warn my-6 flex-wrap items-center justify-between" role="status">
        <span>Your session could not be checked. Retry without signing in again.</span>
        <NdButton variant="secondary" onClick={() => void refresh()}>Retry session</NdButton>
      </div>
    );
  }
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

  const key = productKeyFromPath(pathname ?? "") ?? (product === "leads" || product === "intelligence" ? product : null);
  const nav = key ? productNavByKey(key) : null;
  const accent = nav?.accent ?? spec?.accent ?? "#7C5CFF";

  return (
    <div className="my-4 grid overflow-hidden rounded-[20px] border border-[var(--line-1)] bg-[var(--ink-2)] lg:grid-cols-[1fr_440px]">
      <div className="relative hidden overflow-hidden border-r border-[var(--line-1)] p-10 lg:block">
        <div className="n-grid-bg pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_80%_70%_at_30%_30%,#000,transparent)]" aria-hidden />
        <div className="pointer-events-none absolute -left-20 -top-24 h-80 w-80 rounded-full blur-[90px]" style={{ background: `${accent}33` }} aria-hidden />
        <div className="relative">
          {key ? <ProductIcon product={key} size="lg" /> : <span className="grid h-10 w-10 place-items-center overflow-hidden"><N0roMark size={36} /></span>}
          <p className="n-eyebrow mt-8" style={{ color: accent }}>{nav ? `${nav.label} · ${nav.subtitle}` : "One account"}</p>
          <h2 className="mt-3 max-w-md text-[28px] font-semibold leading-[1.12] tracking-[-0.03em]">
            {nav?.description ?? spec?.value ?? "One account for Leads, E-commerce, Verify and Intelligence."}
          </h2>
          <ul className="mt-8 space-y-3 text-[13.5px] text-[var(--fg-2)]">
            {["One account across all four products", "Source, date and status on every result", "Each paid product starts with a 2-day trial — $0 today, card required"].map((t) => (
              <li key={t} className="flex gap-2.5">
                <Check className="mt-0.5 h-4 w-4 flex-none" style={{ color: accent }} />
                {t}
              </li>
            ))}
          </ul>
          <p className="n-small mt-10 max-w-md">
            Prefer to look first? <a href="/demo" className="n-link">Try the interactive demo</a> without an account.
          </p>
        </div>
      </div>

      <div className="p-6 sm:p-10">
        <div className="n-tabs" role="tablist" aria-label="Authentication">
          <button type="button" role="tab" aria-selected={mode === "signup"} className="n-tab" data-active={mode === "signup"} onClick={() => setMode("signup")}>
            Create account
          </button>
          <button type="button" role="tab" aria-selected={mode === "signin"} className="n-tab" data-active={mode === "signin"} onClick={() => setMode("signin")}>
            Sign in
          </button>
        </div>
        <h1 className="mt-6 text-[22px] font-semibold tracking-[-0.025em]">{mode === "signup" ? "Create your N0RO account" : "Welcome back"}</h1>
        <p className="mt-1.5 text-[13px] text-[var(--fg-3)]">
          {mode === "signup" ? "Then choose a card-required 2-day trial: $0 today, followed by automatic monthly billing unless you cancel before trial end." : "Sign in to load your lists, keys, usage and billing."}
        </p>

        <a href={`/auth/google?next=${encodeURIComponent(returnTo)}`} className="n-btn n-btn--secondary mt-6 w-full">
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.1 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"/></svg>
          Continue with Google
        </a>
        <div className="my-5 flex items-center gap-3 text-[11.5px] text-[var(--fg-4)]">
          <span className="h-px flex-1 bg-[var(--line-1)]" /> or with email <span className="h-px flex-1 bg-[var(--line-1)]" />
        </div>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label className="n-label">
            Work email
            <input className="n-input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          </label>
          <label className="n-label">
            Password
            <span className="relative block">
              <input
                className="n-input pr-10"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8+ characters"
              />
              <button
                type="button"
                className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-[var(--fg-3)] hover:text-[var(--fg-1)]"
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>
          {error ? <p className="n-notice n-notice--error" role="alert">{error}</p> : null}
          <button type="submit" disabled={busy} className="n-btn n-btn--primary mt-2 w-full">
            {busy ? "Working…" : mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
