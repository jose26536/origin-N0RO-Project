"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { PRODUCT_NAV, type ProductNavKey } from "@/lib/noro-data/product-nav";

function isActive(pathname: string, href: string, key: ProductNavKey) {
  if (key === "verify") return pathname.startsWith("/verify");
  if (key === "docs") return pathname.startsWith("/data/docs");
  if (key === "api") {
    return pathname.startsWith("/data/api") || pathname.startsWith("/data/playground");
  }
  return pathname.startsWith(href);
}

export function ProductNavLinks({
  variant = "header",
  includePricing = false,
  className = "",
  onNavigate,
}: {
  variant?: "header" | "mobile" | "rail";
  includePricing?: boolean;
  className?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "/";

  if (variant === "mobile") {
    return (
      <div className={`flex flex-col gap-1 ${className}`}>
        {PRODUCT_NAV.map((link) => {
          const active = isActive(pathname, link.href, link.key);
          return (
            <Link
              key={link.key}
              href={link.href}
              onClick={onNavigate}
              className="noro-product-link-mobile"
              data-active={active ? "true" : "false"}
              style={{ "--nav-accent": link.accent } as CSSProperties}
            >
              <span className="noro-product-dot" aria-hidden />
              <span>
                <span className="block text-[14px] font-semibold tracking-[0.02em]">{link.label}</span>
                <span className="mt-0.5 block text-[11px] font-normal text-[#6E7281]">
                  {link.subtitle}
                </span>
              </span>
            </Link>
          );
        })}
        {includePricing ? (
          <a
            href="/#pricing"
            onClick={onNavigate}
            className="rounded-[12px] px-3 py-2.5 text-[14px] font-medium text-[#A8AABC] hover:bg-[#1A1D2E] hover:text-white"
          >
            Pricing
          </a>
        ) : null}
      </div>
    );
  }

  if (variant === "rail") {
    return (
      <div className={`grid gap-1.5 ${className}`}>
        {PRODUCT_NAV.map((link) => {
          const active = isActive(pathname, link.href, link.key);
          return (
            <Link
              key={link.key}
              href={link.href}
              onClick={onNavigate}
              className="noro-product-rail-link"
              data-active={active ? "true" : "false"}
              style={{ "--nav-accent": link.accent } as CSSProperties}
              title={link.subtitle}
            >
              <span className="noro-product-dot" aria-hidden />
              <span className="truncate">{link.label}</span>
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <nav className={`flex items-center gap-1.5 xl:gap-2 ${className}`} aria-label="Products">
      {PRODUCT_NAV.map((link) => {
        const active = isActive(pathname, link.href, link.key);
        return (
          <Link
            key={link.key}
            href={link.href}
            className="noro-product-link"
            data-active={active ? "true" : "false"}
            style={{ "--nav-accent": link.accent } as CSSProperties}
          >
            <span className="noro-product-dot" aria-hidden />
            {link.label}
          </Link>
        );
      })}
      {includePricing ? (
        <a href="/#pricing" className="noro-product-link" style={{ "--nav-accent": "#A8AABC" } as CSSProperties}>
          Pricing
        </a>
      ) : null}
    </nav>
  );
}
