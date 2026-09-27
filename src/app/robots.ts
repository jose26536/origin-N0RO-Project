import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/verify"],
      disallow: ["/api/", "/data/", "/internal/", "/unsubscribe"],
    },
    sitemap: "https://n0ro.com/sitemap.xml",
    host: "https://n0ro.com",
  };
}
