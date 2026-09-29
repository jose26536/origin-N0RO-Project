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

const PRODUCTS: Array<NoroProductId | "verify"> = ["verify", "api", "leads", "intelligence"];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/data";
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const product = productFromWorkspacePath(pathname);
  const session = useNoroSessionOptional();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const nav = product ? PRODUCT_ROUTE_MAP[product].nav : [];

  return (
    <div className="nd-root flex min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <aside
        className={ndCls(
          "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r bg-[var(--bg-primary)] transition-[width] duration-300 lg:flex",
          collapsed ? "w-20" : "w-[240px]",
        )}
        style={{ borderColor: "rgba(124,92,255,0.08)" }}
      >
        <div className="flex h-16 items-center justify-between gap-2 px-4">
          <Link href={session?.snap ? "/data" : "/"} className="flex min-w-0 items-center">
            {collapsed ? (
              <span className="noro-caption text-[#7C5CFF]">N</span>
            ) : (
              <NoroWordmark size={28} />
            )}
          </Link>
          <button
            type="button"
            className="noro-btn noro-btn-ghost hidden px-2 lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>
        <ProductSwitcher active={product} collapsed={collapsed} />
        <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Product">
          {nav.map((item) => {
            const active = isActive(item.href, item.tab, pathname, tab);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={ndCls(
                  "block rounded-[10px] border-l-2 px-3 py-2 text-[13px] font-medium transition-colors duration-150",
                  active
                    ? "border-l-[#7C5CFF] bg-[rgba(124,92,255,0.12)] text-white"
                    : "border-l-transparent text-[#A8AABC] hover:bg-[rgba(124,92,255,0.06)] hover:text-white",
                  collapsed && "truncate px-2 text-center text-[11px]",
                )}
              >
                {collapsed ? item.label.slice(0, 1) : item.label}
              </Link>
            );
          })}
        </nav>
        <nav
          className="border-t px-3 py-3"
          style={{ borderColor: "rgba(124,92,255,0.08)" }}
          aria-label="Account"
        >
          {SHARED_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-[10px] px-3 py-2 text-[12px] text-[#6E7281] hover:text-white"
            >
              {collapsed ? "·" : item.label}
            </Link>
          ))}
          {session?.snap ? (
            <button
              type="button"
              className="mt-1 w-full rounded-[10px] px-3 py-2 text-left text-[12px] text-[#6E7281] hover:text-white"
              onClick={() => void session.signOut()}
            >
              {collapsed ? "Out" : "Sign out"}
            </button>
          ) : null}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-40 border-b bg-[var(--bg-secondary)]/90 backdrop-blur"
          style={{ borderColor: "rgba(124,92,255,0.1)" }}
        >
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                type="button"
                className="rounded-[10px] border border-[rgba(124,92,255,0.16)] p-2 text-white"
                aria-label={open ? "Close navigation" : "Open navigation"}
                onClick={() => setOpen((v) => !v)}
              >
                {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <NoroWordmark size={24} />
            </div>
            <div className="hidden min-w-0 lg:block">
              <p className="noro-caption text-[#6E7281]">
                {product ? PRODUCT_ROUTE_MAP[product].name : "NORO"}
              </p>
              <p className="truncate text-[13px] text-[#A8AABC]">
                {session?.snap ? session.snap.account.email : "Workspace"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="noro-ai-chip hidden sm:inline-flex">NORO AI</span>
              {session?.snap ? (
                <span className="hidden text-[12px] text-[#A8AABC] md:inline">
                  {session.snap.account.creditBalance.toLocaleString()} credits
                </span>
              ) : (
                <Link href="/data" className="noro-btn noro-btn-ghost text-[12px]">
                  Sign in
                </Link>
              )}
            </div>
          </div>
          {open ? (
            <div className="border-t border-[rgba(124,92,255,0.1)] px-3 py-3 lg:hidden">
              <ProductSwitcher active={product} collapsed={false} />
              <nav className="mt-3 grid grid-cols-2 gap-1">
                {nav.concat(SHARED_NAV).map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-[10px] px-3 py-2 text-[13px] text-[#A8AABC] hover:bg-[rgba(124,92,255,0.08)]"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          ) : null}
        </header>
        <div className="flex-1 bg-[var(--bg-primary)] p-4 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

function ProductSwitcher({
  active,
  collapsed,
}: {
  active: NoroProductId | null;
  collapsed: boolean;
}) {
  const router = useRouter();
  const session = useNoroSessionOptional();
  return (
    <div
      className={ndCls(
        "mx-3 grid gap-1 rounded-xl border border-[rgba(124,92,255,0.12)] bg-[rgba(10,14,39,0.55)] p-1",
        collapsed ? "grid-cols-1" : "grid-cols-2",
      )}
    >
      {PRODUCTS.map((id) => {
        const href = id === "verify" ? "/verify" : PRODUCT_ROUTE_MAP[id].href;
        const label = id === "intelligence" ? "Intel" : id === "verify" ? "Verify" : id;
        const isActiveProduct =
          id === "verify" ? false : active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (id !== "verify" && session?.snap) {
                void session.post({ action: "set_product", product: id });
              }
              router.push(href);
            }}
            className={ndCls(
              "rounded-[10px] px-1 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors duration-150",
              isActiveProduct
                ? "bg-[#7C5CFF] text-white shadow-[0_0_16px_rgba(124,92,255,0.35)]"
                : "text-[#A8AABC] hover:text-white",
            )}
          >
            {collapsed ? label.slice(0, 1) : label}
          </button>
        );
      })}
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
