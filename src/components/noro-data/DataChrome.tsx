"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NoroWordmark } from "@/app/(marketing)/_components/noro-logo";
import { NORO_PRODUCTS, productFromPath } from "@/lib/noro-data/products";
import { ProductSwitcher } from "./ProductSwitcher";
import { ndCls } from "./ui";

export function DataChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/data";
  const productId = productFromPath(pathname);
  const product = NORO_PRODUCTS.find((p) => p.id === productId) ?? null;
  const nav = product?.nav ?? [
    { href: "/data", label: "Product" },
    { href: "/data/api", label: "API" },
    { href: "/data/leads", label: "Leads" },
    { href: "/data/intelligence", label: "Intelligence" },
    { href: "/data/sources", label: "Sources" },
    { href: "/data/docs", label: "Docs" },
  ];
  const cta =
    productId === "leads"
      ? { href: "/data/leads", label: "Open Leads" }
      : productId === "intelligence"
        ? { href: "/data/intelligence", label: "Open Intelligence" }
        : { href: "/data/console", label: "Get API key" };

  return (
    <div className="nd-root min-h-dvh bg-[var(--noro-bg)] text-[var(--noro-text)]">
      <header className="sticky top-0 z-40 border-b border-[var(--noro-border)] bg-[var(--noro-bg)]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/data" className="flex shrink-0 items-center gap-2">
            <NoroWordmark size={26} />
            <span className="hidden text-[12px] font-medium tracking-wide text-[var(--noro-text-muted)] sm:inline">
              Data
            </span>
          </Link>
          <div className="hidden md:block">
            <ProductSwitcher />
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <nav className="flex min-w-0 items-center gap-0.5 overflow-x-auto text-[12px] sm:text-[13px]">
              {nav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={ndCls(
                    "whitespace-nowrap rounded-md px-2.5 py-1.5 text-[var(--noro-text-muted)] hover:bg-white/[0.04] hover:text-white",
                    pathname === item.href.split("?")[0] && item.href.includes("tab=") === false
                      ? "text-white"
                      : "",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <Link
              href={cta.href}
              className="shrink-0 rounded-lg bg-[var(--noro-accent)] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[var(--noro-accent-hover)]"
            >
              {cta.label}
            </Link>
          </div>
        </div>
        <div className="border-t border-[var(--noro-border)] px-4 py-2 md:hidden">
          <ProductSwitcher />
        </div>
      </header>
      {children}
      <footer className="border-t border-[var(--noro-border)] py-8 text-center text-[12px] text-[#6b7280]">
        {product
          ? `${product.name} · ${product.tagline}`
          : "NORO Data · One data network. Three ways to use it."}
      </footer>
    </div>
  );
}
