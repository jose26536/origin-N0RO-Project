"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
function product(path: string): string | undefined { return path.startsWith("/verify") ? "verify" : path === "/api" || /^\/data\/(api|playground)(?:\/|$)/.test(path) ? "api" : path.startsWith("/data/intelligence") ? "intelligence" : path.startsWith("/data/leads") ? "leads" : undefined; }
export function BehaviorBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || navigator.webdriver) return;
    let source: Record<string,string> = {};
    const params = new URLSearchParams(window.location.search);
    for (const key of ["utm_source", "utm_medium", "utm_campaign"]) { const value = params.get(key); if (value) source[key] = value; }
    try { const ref = new URL(document.referrer); if (!["n0ro.com", "www.n0ro.com", location.hostname].includes(ref.hostname)) source.referrerHost = ref.hostname; } catch { /* No referrer available. */ }
    let chain = Promise.resolve();
    function send(events: Record<string,unknown>[]) {
      // Serialize initial page + clicks so parallel responses cannot issue competing identities.
      chain = chain.then(async () => { await fetch("/api/noro-data/behavior", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(events.map(e => ({ path: pathname, product: product(pathname), ...source, ...e }))), keepalive: true }).catch(() => undefined); });
    }
    const opening: Record<string,unknown>[] = [{ event: "page_view" }];
    if (product(pathname)) opening.push({ event: "product_open" });
    if (product(pathname) === "api") opening.push({ event: "api_open" });
    let pricingSeen = pathname === "/data/billing";
    if (pricingSeen) opening.push({ event: "pricing_view" });
    send(opening);
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest("a,button") : null;
      if (!target || target.hasAttribute("disabled") || !(target.matches("a[href]") || target.classList.contains("noro-btn") || target.hasAttribute("data-noro-trial"))) return;
      const text = target.textContent || "";
      const trial = target.hasAttribute("data-noro-trial") || /start free trial/i.test(text);
      let selected = target.getAttribute("data-noro-product") || undefined;
      if (target instanceof HTMLAnchorElement) { const url = new URL(target.href, location.href); selected ||= ["verify","api","intelligence","leads"].includes(url.searchParams.get("product") || "") ? url.searchParams.get("product")! : product(url.pathname); }
      const events: Record<string,unknown>[] = [{ event: "cta_click", product: selected || product(pathname), metadata: { action: trial ? "trial" : "navigation" } }];
      if (trial) events.push({ event: "trial_click", product: selected || product(pathname) });
      send(events);
    };
    document.addEventListener("click", click, true);
    const pricing = document.getElementById("pricing");
    const observer = pricing ? new IntersectionObserver(entries => { if (!pricingSeen && entries.some(e => e.isIntersecting)) { pricingSeen = true; send([{ event: "pricing_view" }]); } }, { threshold: 0.1 }) : null;
    if (pricing) observer?.observe(pricing);
    return () => { document.removeEventListener("click", click, true); observer?.disconnect(); };
  }, [pathname]);
  return null;
}
