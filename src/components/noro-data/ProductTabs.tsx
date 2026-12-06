"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { CSSProperties } from "react";
import { PRODUCT_NAV, productKeyFromPath } from "@/lib/noro-data/product-nav";

/** In-page product sections (the rail carries the same links on large screens). */
export function ProductTabs({ className = "" }: { className?: string }) {
  const pathname = usePathname() ?? "";
  const tab = useSearchParams()?.get("tab") ?? null;
  const key = productKeyFromPath(pathname);
  if (!key) return null;
  const product = PRODUCT_NAV.find((p) => p.key === key)!;
  return (
    <nav className={`n-underline-tabs mb-6 lg:hidden ${className}`} aria-label={`${product.label} sections`} style={{ "--accent": product.accent } as CSSProperties}>
      {product.sub.map((s) => {
        const [path, query] = s.href.split("?");
        const t = query ? new URLSearchParams(query).get("tab") : null;
        const active = path.includes("#") ? false : t ? pathname === path && tab === t : pathname === path && (!tab || tab === s.tab);
        return (
          <Link key={s.href} href={s.href} className="n-underline-tab" data-active={active ? "true" : "false"}>
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
