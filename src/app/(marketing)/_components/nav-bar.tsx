"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { API_ENTRY, DATA_ENTRY } from "@/lib/marketing/pipeline-data";
import { AskAiTrigger } from "@/components/noro-data/AskAiAssistant";
import { ProductNavLinks } from "@/components/noro-data/ProductNavLinks";
import { useNoroSessionOptional } from "@/components/noro-data/session";
import { NoroWordmark } from "./noro-logo";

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
      className={`sticky top-0 z-50 border-b backdrop-blur-xl transition-[background,box-shadow] duration-300 ${
        scrolled
          ? "bg-[#050609]/94 shadow-[0_8px_32px_rgba(0,0,0,0.4)]"
          : "bg-[#0A0E1F]/78"
      }`}
      style={{ borderColor: "rgba(124,92,255,0.12)" }}
    >
      <div className="mx-auto flex h-[4.25rem] max-w-[1240px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
        <Link href="/" className="shrink-0">
          <NoroWordmark size={30} className="[&>span:last-child]:text-[18px]" />
        </Link>

        <div className="absolute left-1/2 hidden -translate-x-1/2 lg:block">
          <ProductNavLinks includePricing />
        </div>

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
            className="text-[13px] font-medium text-[#A8AABC] transition-colors hover:text-white"
          >
            {authed ? (session?.snap?.account.email ?? "Workspace") : "Sign in"}
          </Link>
          <Link href={authed ? "/data" : API_ENTRY} className="noro-btn noro-btn-primary !min-h-10 px-4 text-[13px]">
            {authed ? "Open NORO" : "Start Free Trial"}
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-[12px] border border-[rgba(124,92,255,0.2)] p-2 text-[#F8F9FB] lg:hidden"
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
          open ? "max-h-[40rem] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <div className="px-5 py-4">
          <div className="mb-3 flex items-center gap-2">
            <NoroWordmark size={26} />
          </div>
          <ProductNavLinks variant="mobile" includePricing onNavigate={() => setOpen(false)} />
          <div className="mt-3 flex flex-col gap-2 border-t border-[rgba(124,92,255,0.1)] pt-3">
            <AskAiTrigger className="justify-start px-3 py-2.5" />
            <Link
              href={authed ? "/data" : DATA_ENTRY}
              className="rounded-[12px] px-3 py-2.5 text-sm font-medium text-[#A8AABC]"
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
        </div>
      </div>
    </header>
  );
}
