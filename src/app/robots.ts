import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", allow: ["/", "/data/api", "/data/intelligence", "/data/leads", "/data/docs"], disallow: ["/api/", "/internal/", "/data/account", "/data/console", "/data/billing", "/unsubscribe"] }, sitemap: "https://n0ro.com/sitemap.xml", host: "https://n0ro.com" }; }
