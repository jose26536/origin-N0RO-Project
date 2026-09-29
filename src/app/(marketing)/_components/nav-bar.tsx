"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { API_ENTRY, DATA_ENTRY, NAV_LINKS } from "@/lib/marketing/pipeline-data";
import { AskAiTrigger } from "@/components/noro-data/AskAiAssistant";
import { useNoroSessionOptional } from "@/components/noro-data/session";

const PRODUCT_ACCENT: Record<string, string> = {
  Verify: "#00C853",
  API: "#2E7FFF",
  Intelligence: "#7C5CFF",
  Leads: "#00D9FF",
  Docs: "#C0C4D4",
  Pricing: "#A8AABC",
};

export default function NavBar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname() ?? "/";
  const session = useNoroSessionOptional();
  const authed = Boolean(session?.snap);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 border-b backdrop-blur-xl transition-[background,box-shadow] duration-300 ${
        scrolled
          ? "bg-[#050609]/94 shadow-[0_8px_32px_rgba(0,0,0,0.4)]"
          : "bg-[#0A0E1F]/78"
      }`}
      style={{ borderColor: "rgba(124,92,255,0.12)" }}
    >
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-6 px-6 sm:px-10">
        <Link
          href="/"
          className="shrink-0 text-[20px] font-bold tracking-[-0.03em] text-[#F8F9FB]"
        >
          NORO
        </Link>

        <nav
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-9 xl:gap-11 lg:flex"
          aria-label="Primary"
        >
          {NAV_LINKS.map((link) => {
            const accent = PRODUCT_ACCENT[link.label] ?? "#7C5CFF";
            const active =
              link.href.startsWith("/#")
                ? false
                : pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <a
                key={link.href + link.label}
                href={link.href}
                className="noro-nav-link noro-nav-product"
                data-active={active ? "true" : "false"}
                style={{ "--nav-accent": accent } as CSSProperties}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <AskAiTrigger className="hidden lg:inline-flex" />
          <Link
            href={
              authed
                ? session?.snap?.account.preferredProduct === "leads"
                  ? "/data/leads"
                  : session?.snap?.account.preferredProduct === "intelligence"
                    ? "/data/intelligence"
                    : "/data"
                : DATA_ENTRY
            }
            className="noro-nav-link"
          >
            {authed ? (session?.snap?.account.email ?? "Workspace") : "Sign in"}
          </Link>
          <Link href={authed ? "/data" : API_ENTRY} className="noro-btn noro-btn-primary !min-h-10 px-4 text-[13px]">
            {authed ? "Open NORO" : "Start Free Trial"}
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-[10px] border border-[rgba(124,92,255,0.2)] p-2 text-[#F8F9FB] lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <div
        id="mobile-nav"
        className={`overflow-hidden border-t border-[rgba(124,92,255,0.1)] bg-[#050609]/98 transition-[max-height,opacity] duration-300 lg:hidden ${
          open ? "max-h-[36rem] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <nav className="flex flex-col gap-1 px-5 py-3" aria-label="Mobile">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href + link.label}
              href={link.href}
              className="rounded-[10px] px-3 py-2.5 text-sm font-medium text-[#A8AABC] hover:bg-[#1A1D2E] hover:text-[#F8F9FB]"
              style={{ borderLeft: `2px solid ${PRODUCT_ACCENT[link.label] ?? "transparent"}` }}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-[rgba(124,92,255,0.1)] pt-3">
            <AskAiTrigger className="justify-start px-3 py-2.5" />
            <Link
              href={authed ? "/data" : DATA_ENTRY}
              className="rounded-[10px] px-3 py-2.5 text-sm font-light text-[#A8AABC]"
              onClick={() => setOpen(false)}
            >
              {authed ? "Open workspace" : "Sign in"}
            </Link>
            <Link
              href={authed ? "/data" : "/verify"}
              className="noro-btn noro-btn-primary w-full"
              onClick={() => setOpen(false)}
            >
              {authed ? "Continue" : "Start Free Trial"}
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
