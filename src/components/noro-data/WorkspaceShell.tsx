"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import { PRODUCT_ROUTE_MAP, SHARED_NAV, productFromWorkspacePath } from "@/lib/noro-data/architecture";
import type { NoroProductId } from "@/lib/noro-data/types";
import { ndCls } from "./ui";
import { useNoroSessionOptional } from "./session";

const PRODUCTS: NoroProductId[] = ["api", "leads", "intelligence"];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/data";
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const product = productFromWorkspacePath(pathname);
  const session = useNoroSessionOptional();
  const [open, setOpen] = useState(false);
  const nav = product ? PRODUCT_ROUTE_MAP[product].nav : [];

  return (
    <div className="nd-root flex min-h-dvh bg-[var(--noro-bg)] text-[var(--noro-text)]">
      <aside className="sticky top-0 hidden h-dvh w-[228px] shrink-0 flex-col overflow-hidden border-r border-[var(--noro-border)] bg-[#08090e] lg:flex">
        <Link href={session?.snap ? "/data" : "/"} className="flex h-[64px] items-center gap-2 px-5">
          <NoroWordmark size={28} />
        </Link>
        <ProductSwitcher active={product} />
        <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Product">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={ndCls(
                "block rounded-lg px-3 py-2 text-[13px] font-medium text-[#9b98a8] hover:bg-white/[0.04] hover:text-white",
                isActive(item.href, item.tab, pathname, tab) && "bg-white/[0.06] text-white",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <nav className="border-t border-white/[0.06] px-3 py-3" aria-label="Account">
          {SHARED_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-lg px-3 py-2 text-[12px] text-[#6b7280] hover:text-white"
            >
              {item.label}
            </Link>
          ))}
          {session?.snap ? (
            <button
              type="button"
              className="mt-1 w-full rounded-lg px-3 py-2 text-left text-[12px] text-[#6b7280] hover:text-white"
              onClick={() => void session.signOut()}
            >
              Sign out
            </button>
          ) : null}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-[var(--noro-border)] bg-[var(--noro-bg)]/90 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                type="button"
                className="rounded-lg border border-white/10 p-2 text-white"
                aria-label={open ? "Close navigation" : "Open navigation"}
                onClick={() => setOpen((v) => !v)}
              >
                {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <NoroWordmark size={24} />
            </div>
            <p className="hidden min-w-0 truncate text-[13px] text-[#9b98a8] lg:block">
              {product ? PRODUCT_ROUTE_MAP[product].name : "NORO"}
              {session?.snap ? ` · ${session.snap.account.email}` : ""}
            </p>
            <div className="flex items-center gap-2">
              <span className="noro-ai-chip hidden sm:inline-flex">NORO AI</span>
              {session?.snap ? (
                <span className="hidden text-[12px] text-[#9b98a8] md:inline">
                  {session.snap.account.creditBalance.toLocaleString()} credits
                </span>
              ) : (
                <Link href="/data" className="text-[12px] font-semibold text-white">
                  Sign in
                </Link>
              )}
            </div>
          </div>
          {open ? (
            <div className="border-t border-white/[0.06] px-3 py-3 lg:hidden">
              <ProductSwitcher active={product} />
              <nav className="mt-3 grid grid-cols-2 gap-1">
                {nav.concat(SHARED_NAV).map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-md px-3 py-2 text-[13px] text-[#c4c2d0] hover:bg-white/[0.04]"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          ) : null}
        </header>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}

function ProductSwitcher({ active }: { active: NoroProductId | null }) {
  const router = useRouter();
  const session = useNoroSessionOptional();
  return (
    <div className="mx-3 grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-black/30 p-1">
      {PRODUCTS.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => {
            if (session?.snap) {
              void session.post({ action: "set_product", product: id });
            }
            router.push(PRODUCT_ROUTE_MAP[id].href);
          }}
          className={ndCls(
            "rounded-lg px-1 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9b98a8]",
            active === id && "bg-white/[0.08] text-white",
          )}
        >
          {id === "intelligence" ? "Intel" : id}
        </button>
      ))}
    </div>
  );
}

function isActive(href: string, tab: string | undefined, pathname: string, current: string | null) {
  if (href === "/data/docs") return pathname.startsWith("/data/docs");
  if (href === "/data/sources") return pathname.startsWith("/data/sources");
  if (!tab || tab === "overview" || tab === "discover" || tab === "research") {
    return pathname === href.split("?")[0] && !current;
  }
  return pathname === href.split("?")[0] && current === tab;
}
