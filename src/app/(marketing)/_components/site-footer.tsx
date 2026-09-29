import Link from "next/link";
import { Send } from "lucide-react";
import { FOOTER } from "@/lib/marketing/pipeline-data";
import { NoroWordmark } from "./noro-logo";

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M18.2 2H21l-6.6 7.5L22 22h-6.2l-4.9-6.4L5.4 22H2.6l7-8L2 2h6.3l4.4 5.8L18.2 2Zm-1.1 18h1.7L7 3.9H5.2L17.1 20Z" />
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.9 9.6.5.1.7-.2.7-.5v-1.9c-2.8.6-3.4-1.4-3.4-1.4-.4-1.1-1-1.4-1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.7.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.3 9.3 0 0 1 5 0c2-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5 4-1.3 6.9-5.1 6.9-9.6C22 6.6 17.5 2 12 2Z" />
    </svg>
  );
}

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M6.5 9H3V21h3.5V9ZM4.8 3A2 2 0 1 0 4.8 7a2 2 0 0 0 0-4ZM21 21h-3.5v-6.3c0-1.7-.7-2.5-1.9-2.5-1.2 0-1.9.9-1.9 2.5V21H10V9h3.4v1.6c.6-.9 1.7-1.9 3.6-1.9 2.6 0 4 1.6 4 5V21Z" />
    </svg>
  );
}

function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M23 7.5a3 3 0 0 0-2.1-2.1C19.2 5 12 5 12 5s-7.2 0-8.9.4A3 3 0 0 0 1 7.5 31.5 31.5 0 0 0 1 12a31.5 31.5 0 0 0 .1 4.5 3 3 0 0 0 2.1 2.1C4.8 19 12 19 12 19s7.2 0 8.9-.4a3 3 0 0 0 2.1-2.1A31.5 31.5 0 0 0 23 12a31.5 31.5 0 0 0 0-4.5ZM10 15.2V8.8L15.5 12 10 15.2Z" />
    </svg>
  );
}

const SOCIAL_ICONS = {
  x: XIcon,
  github: GithubIcon,
  linkedin: LinkedinIcon,
  youtube: YoutubeIcon,
} as const;

export default function SiteFooter() {
  return (
    <footer id="company" className="border-t border-white/[0.08] bg-[#090b11]">
      <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.15fr_repeat(4,minmax(0,1fr))_1.1fr]">
          <div>
            <NoroWordmark size={32} />
            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-[#9b98a8]">
              {FOOTER.blurb}
            </p>
          </div>

          {FOOTER.columns.map((col) => (
            <div key={col.title}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white">
                {col.title}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={`${col.title}-${link.label}`}>
                    <a
                      href={link.href}
                      className="text-[13px] text-[#9b98a8] transition-colors hover:text-white"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div id="docs">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white">
              Stay updated
            </h3>
            <p className="mt-3 text-[13px] text-[#9b98a8]">
              Product updates and engineering notes.
            </p>
            <form className="mt-4 flex gap-2">
              <label htmlFor="footer-email" className="sr-only">
                Email
              </label>
              <input
                id="footer-email"
                type="email"
                name="email"
                placeholder="you@company.com"
                className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#05060a] px-3 py-2.5 text-sm text-white placeholder:text-[#6b7280]"
              />
              <button
                type="button"
                className="mkt-grad-btn inline-flex items-center justify-center rounded-xl px-3.5 text-white"
                aria-label="Subscribe"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-3 text-[11px] uppercase tracking-[0.05em] text-[#6E7281]">
          <span className="noro-chip noro-chip-inactive">SSL</span>
          <span className="noro-chip noro-chip-inactive">Privacy</span>
          <span className="noro-chip noro-chip-inactive">Terms</span>
          <span>No credit card for first Verify checks</span>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-[rgba(124,92,255,0.1)] pt-6 sm:flex-row sm:items-center">
          <p className="text-[13px] text-[#6E7281]">
            {FOOTER.copyright}. All rights reserved.
          </p>
          <ul className="flex items-center gap-2">
            {FOOTER.social.map((item) => {
              const Icon = SOCIAL_ICONS[item.id];
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[rgba(124,92,255,0.12)] text-[#A8AABC] transition-all duration-150 hover:-translate-y-0.5 hover:border-[rgba(124,92,255,0.4)] hover:text-white"
                    aria-label={item.label}
                  >
                    <Icon className="h-4 w-4" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </footer>
  );
}
