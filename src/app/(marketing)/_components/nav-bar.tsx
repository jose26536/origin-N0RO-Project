"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { API_ENTRY, DATA_ENTRY, NAV_LINKS } from "@/lib/marketing/pipeline-data";
import { NoroWordmark } from "./noro-logo";
import { useNoroSessionOptional } from "@/components/noro-data/session";

export default function NavBar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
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
      className={`sticky top-0 z-50 border-b border-white/[0.08] backdrop-blur-xl transition-colors ${
        scrolled ? "bg-[#05060a]/85" : "bg-[#05060a]/55"
      }`}
    >
      <div className="mx-auto flex h-[68px] max-w-[1180px] items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="shrink-0 rounded-lg">
          <NoroWordmark size={34} priority />
        </Link>

        <nav
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-6 lg:flex"
          aria-label="Primary"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href + link.label}
              href={link.href}
              className="text-[13px] font-medium text-[#c4c2d0] transition-colors hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-4 md:flex">
          <Link
            href={authed ? (session?.snap?.account.preferredProduct === "leads" ? "/data/leads" : session?.snap?.account.preferredProduct === "intelligence" ? "/data/intelligence" : "/data") : DATA_ENTRY}
            className="text-[13px] font-medium text-[#c4c2d0] transition-colors hover:text-white"
          >
            {authed ? session?.snap?.account.email ?? "Workspace" : "Sign in"}
          </Link>
          <Link
            href={authed ? "/data" : API_ENTRY}
            className="mkt-grad-btn rounded-full px-4 py-2 text-[13px] font-semibold text-white shadow-[0_0_22px_rgba(168,85,247,0.4)] transition-transform hover:-translate-y-0.5"
          >
            {authed ? "Open NORO" : "Start free"}
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] p-2 text-white lg:hidden"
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
        className={`overflow-hidden border-t border-white/[0.08] bg-[#05060a]/95 transition-[max-height,opacity] duration-300 lg:hidden ${
          open ? "max-h-[32rem] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <nav className="flex flex-col gap-1 px-5 py-3" aria-label="Mobile">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href + link.label}
              href={link.href}
              className="rounded-lg px-3 py-2.5 text-sm text-[#9b98a8] hover:bg-[#0e1118] hover:text-white"
              onClick={() => setOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-white/[0.08] pt-3">
            <Link
              href={authed ? "/data" : DATA_ENTRY}
              className="rounded-lg px-3 py-2.5 text-sm text-[#9b98a8]"
              onClick={() => setOpen(false)}
            >
              {authed ? "Open workspace" : "Sign in"}
            </Link>
            <Link
              href={authed ? "/data" : API_ENTRY}
              className="mkt-grad-btn rounded-full px-4 py-2.5 text-center text-sm font-semibold text-white"
              onClick={() => setOpen(false)}
            >
              {authed ? "Continue" : "Start free"}
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
