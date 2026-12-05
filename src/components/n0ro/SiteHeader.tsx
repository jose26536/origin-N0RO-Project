"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, ChevronDown, CodeXml, Menu, X } from "lucide-react";
import { PRODUCT_NAV } from "@/lib/noro-data/product-nav";
import { useNoroSessionOptional } from "@/components/noro-data/session";
import { N0roWordmark, ProductIcon } from "./brand";

export function SiteHeader() {
  const session = useNoroSessionOptional();
  const authed = Boolean(session?.snap);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState<null | "products" | "developers">(null);
  const [mobile, setMobile] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(null);
        setMobile(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const open = (m: "products" | "developers") => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setMenu(m);
  };
  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => setMenu(null), 140);
  };

  return (
    <header
      className={`sticky top-0 z-50 transition-[background,border-color] duration-300 ${
        scrolled || menu || mobile ? "border-b border-[var(--line-1)] bg-[rgba(4,5,10,0.82)] backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="n-container flex h-16 items-center justify-between gap-6">
        <div className="flex items-center gap-10">
          <N0roWordmark href="/" />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            <button
              type="button"
              className="flex h-9 items-center gap-1 rounded-lg px-3 text-[13.5px] font-medium text-[var(--fg-2)] hover:text-[var(--fg-1)]"
              aria-expanded={menu === "products"}
              onMouseEnter={() => open("products")}
              onMouseLeave={scheduleClose}
              onFocus={() => open("products")}
              onClick={() => setMenu((m) => (m === "products" ? null : "products"))}
            >
              Products <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </button>
            <button
              type="button"
              className="flex h-9 items-center gap-1 rounded-lg px-3 text-[13.5px] font-medium text-[var(--fg-2)] hover:text-[var(--fg-1)]"
              aria-expanded={menu === "developers"}
              onMouseEnter={() => open("developers")}
              onMouseLeave={scheduleClose}
              onFocus={() => open("developers")}
              onClick={() => setMenu((m) => (m === "developers" ? null : "developers"))}
            >
              Developers <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </button>
            <Link href="/#evidence" className="flex h-9 items-center rounded-lg px-3 text-[13.5px] font-medium text-[var(--fg-2)] hover:text-[var(--fg-1)]">
              Method
            </Link>
            <Link href="/#pricing" className="flex h-9 items-center rounded-lg px-3 text-[13.5px] font-medium text-[var(--fg-2)] hover:text-[var(--fg-1)]">
              Pricing
            </Link>
          </nav>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          {authed ? (
            <>
              <span className="max-w-[180px] truncate text-[13px] text-[var(--fg-3)]">{session?.snap?.account.email}</span>
              <Link href="/data" className="n-btn n-btn--light n-btn--sm">
                Open workspace <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <>
              <Link href="/data" className="n-btn n-btn--ghost n-btn--sm">
                Sign in
              </Link>
              <Link href="/#pricing" className="n-btn n-btn--light n-btn--sm">
                Start free trial
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--line-2)] text-[var(--fg-1)] lg:hidden"
          aria-expanded={mobile}
          aria-controls="n-mobile-nav"
          aria-label={mobile ? "Close menu" : "Open menu"}
          onClick={() => setMobile((v) => !v)}
        >
          {mobile ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Desktop mega menus */}
      {menu ? (
        <div
          className="absolute inset-x-0 top-16 hidden border-b border-[var(--line-1)] bg-[rgba(4,5,10,0.96)] backdrop-blur-xl lg:block"
          onMouseEnter={() => open(menu)}
          onMouseLeave={scheduleClose}
        >
          <div className="n-container py-6">
            {menu === "products" ? (
              <div className="grid grid-cols-[1fr_280px] gap-8">
                <div className="grid grid-cols-2 gap-2">
                  {PRODUCT_NAV.map((p) => (
                    <Link
                      key={p.key}
                      href={p.href}
                      onClick={() => setMenu(null)}
                      className="group flex gap-3.5 rounded-xl p-3.5 transition-colors hover:bg-white/[0.04]"
                    >
                      <ProductIcon product={p.key} size="lg" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-[14px] font-semibold text-[var(--fg-1)]">
                          {p.label}
                          <span className="n-mono text-[10px] uppercase tracking-[0.12em] text-[var(--fg-4)]">{p.subtitle}</span>
                        </span>
                        <span className="mt-1 block text-[13px] leading-snug text-[var(--fg-3)] group-hover:text-[var(--fg-2)]">{p.description}</span>
                      </span>
                    </Link>
                  ))}
                </div>
                <div className="rounded-xl border border-[var(--line-1)] bg-[var(--ink-2)] p-5">
                  <p className="n-eyebrow">One account</p>
                  <p className="mt-2 text-[14px] font-semibold leading-snug">Four products on one evidence graph.</p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--fg-3)]">Each product has its own 2-day trial. $0 today, card required, then monthly unless canceled.</p>
                  <Link href="/#pricing" onClick={() => setMenu(null)} className="n-link mt-4 inline-flex items-center gap-1 text-[13px]">
                    Compare plans <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid max-w-3xl grid-cols-2 gap-2">
                <Link href="/data/api" onClick={() => setMenu(null)} className="flex gap-3.5 rounded-xl p-3.5 hover:bg-white/[0.04]">
                  <span className="n-product-icon n-product-icon--lg" style={{ ["--accent" as string]: "#2E7FFF" }}>
                    <CodeXml strokeWidth={1.8} />
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">API</span>
                    <span className="mt-1 block text-[13px] text-[var(--fg-3)]">Company endpoints with provenance on every response. Keys, playground and usage.</span>
                  </span>
                </Link>
                <Link href="/data/docs" onClick={() => setMenu(null)} className="flex gap-3.5 rounded-xl p-3.5 hover:bg-white/[0.04]">
                  <span className="n-product-icon n-product-icon--lg" style={{ ["--accent" as string]: "#B9BCCC" }}>
                    <BookOpen strokeWidth={1.8} />
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">Documentation</span>
                    <span className="mt-1 block text-[13px] text-[var(--fg-3)]">Authentication, endpoints, credits and provenance fields.</span>
                  </span>
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Mobile */}
      <div id="n-mobile-nav" className={`overflow-hidden transition-[max-height] duration-300 lg:hidden ${mobile ? "max-h-[44rem]" : "max-h-0"}`}>
        <div className="n-container grid gap-1 pb-5 pt-2">
          <p className="n-eyebrow px-2 pb-1 pt-2">Products</p>
          {PRODUCT_NAV.map((p) => (
            <Link key={p.key} href={p.href} onClick={() => setMobile(false)} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-white/[0.04]">
              <ProductIcon product={p.key} />
              <span>
                <span className="block text-[14px] font-medium">{p.label}</span>
                <span className="block text-[12px] text-[var(--fg-3)]">{p.subtitle}</span>
              </span>
            </Link>
          ))}
          <p className="n-eyebrow px-2 pb-1 pt-4">Developers</p>
          <Link href="/data/api" onClick={() => setMobile(false)} className="rounded-lg px-2 py-2 text-[14px] text-[var(--fg-2)]">API</Link>
          <Link href="/data/docs" onClick={() => setMobile(false)} className="rounded-lg px-2 py-2 text-[14px] text-[var(--fg-2)]">Docs</Link>
          <Link href="/#pricing" onClick={() => setMobile(false)} className="rounded-lg px-2 py-2 text-[14px] text-[var(--fg-2)]">Pricing</Link>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/data" onClick={() => setMobile(false)} className="n-btn n-btn--secondary">{authed ? "Workspace" : "Sign in"}</Link>
            <Link href="/#pricing" onClick={() => setMobile(false)} className="n-btn n-btn--light">Start free trial</Link>
          </div>
        </div>
      </div>
    </header>
  );
}
