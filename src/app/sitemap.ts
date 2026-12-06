import type { MetadataRoute } from "next";
import { publicLiveEndpoints } from "@/lib/noro-data/catalog";

const SITE_URL = "https://n0ro.com";

// Keep this list limited to public pages that are intended to appear in search.
// Workspace, authentication, account, billing, API, and token routes stay out.
const PUBLIC_PAGE_PATHS = [
  "/",
  "/verify",
  "/data/leads",
  "/data/api",
  "/data/intelligence",
  "/commerce",
  "/data/docs",
  "/data/docs/intelligence",
  "/companies",
  "/companies/nvidia",
] as const;

const PUBLIC_ENDPOINT_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/i;

export default function sitemap(): MetadataRoute.Sitemap {
  const urls = new Set<string>();

  for (const path of PUBLIC_PAGE_PATHS) {
    urls.add(new URL(path, SITE_URL).toString());
  }

  for (const endpoint of publicLiveEndpoints()) {
    // This matches the endpoint IDs used by the public docs route and avoids
    // emitting malformed paths if a catalog entry is added with an unsafe ID.
    if (!PUBLIC_ENDPOINT_ID.test(endpoint.id)) continue;

    const path = `/data/docs/${encodeURIComponent(endpoint.id)}`;
    urls.add(new URL(path, SITE_URL).toString());
  }

  return Array.from(urls, (url) => ({ url }));
}
