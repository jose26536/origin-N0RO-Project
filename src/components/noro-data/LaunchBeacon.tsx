"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Lightweight real-visitor beacon — no bots, no invented metrics. */
export function LaunchBeacon() {
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    const path = pathname;
    const product = path.startsWith("/verify")
      ? "verify"
      : path.startsWith("/data/leads")
        ? "leads"
        : path.startsWith("/data/intelligence")
          ? "intelligence"
          : path.startsWith("/data/api") || path.startsWith("/data/playground")
            ? "api"
            : path.startsWith("/data/docs")
              ? "docs"
              : path.startsWith("/data")
                ? "workspace"
                : "home";

    void fetch("/api/noro-data/launch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "visit",
        path,
        ref: typeof document !== "undefined" ? document.referrer : "",
      }),
      keepalive: true,
    }).catch(() => undefined);

    if (product !== "home") {
      void fetch("/api/noro-data/launch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "event", kind: "product_open", product }),
        keepalive: true,
      }).catch(() => undefined);
    }
  }, [pathname]);

  return null;
}
