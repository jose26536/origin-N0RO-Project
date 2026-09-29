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
      className={`sticky top-0 z-50 border-b backdrop-blur-xl transition-colors ${
        scrolled ? "bg-[#111629]/92" : "bg-[#111629]/72"
      }`}
      style={{ borderColor: "rgba(0,102,255,0.1)" }}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-6 sm:px-8">
        <Link href="/" className="shrink-0 rounded-lg">
          <NoroWordmark size={32} priority />
        </Link>

        <nav
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-6 lg:flex"
          aria-label="Primary"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href + link.label}
              href={link.href}
              className="text-[13px] font-medium text-[#A8AABC] transition-colors duration-[150ms] hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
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
            className="noro-btn noro-btn-ghost text-[13px]"
          >
            {authed ? (session?.snap?.account.email ?? "Workspace") : "Sign in"}
          </Link>
          <Link href={authed ? "/data" : API_ENTRY} className="noro-btn noro-btn-primary text-[13px]">
            {authed ? "Open NORO" : "Start Free Trial"}
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-[10px] border border-[rgba(0,102,255,0.16)] p-2 text-white lg:hidden"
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
        className={`overflow-hidden border-t border-[rgba(0,102,255,0.1)] bg-[#111629]/98 transition-[max-height,opacity] duration-300 lg:hidden ${
          open ? "max-h-[32rem] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <nav className="flex flex-col gap-1 px-5 py-3" aria-label="Mobile">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href + link.label}
              href={link.href}
              className="rounded-[10px] px-3 py-2.5 text-sm text-[#A8AABC] hover:bg-[#16192B] hover:text-white"
              onClick={() => setOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-[rgba(0,102,255,0.1)] pt-3">
            <Link
              href={authed ? "/data" : DATA_ENTRY}
              className="rounded-[10px] px-3 py-2.5 text-sm text-[#A8AABC]"
              onClick={() => setOpen(false)}
            >
              {authed ? "Open workspace" : "Sign in"}
            </Link>
            <Link
              href={authed ? "/data" : API_ENTRY}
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
