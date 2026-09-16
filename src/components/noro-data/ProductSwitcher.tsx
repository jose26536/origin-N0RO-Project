"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NORO_PRODUCTS, productFromPath } from "@/lib/noro-data/products";
import { ndCls } from "./ui";

export function ProductSwitcher() {
  const pathname = usePathname() ?? "/data";
  const active = productFromPath(pathname);
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-[var(--noro-border)] bg-black/40 p-0.5">
      {NORO_PRODUCTS.map((product) => {
        const on = active === product.id;
        return (
          <Link
            key={product.id}
            href={product.href}
            className={ndCls(
              "rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]",
              on
                ? "bg-[var(--noro-accent)] text-white"
                : "text-[var(--noro-text-muted)] hover:text-white",
            )}
          >
            {product.id === "api" ? "API" : product.id === "leads" ? "Leads" : "Intelligence"}
          </Link>
        );
      })}
    </div>
  );
}
