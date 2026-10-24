import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
 return ["", "/verify", "/data/api", "/data/docs", "/data/intelligence", "/data/leads", "/companies", "/companies/nvidia"].map(path => ({ url: `https://n0ro.com${path}`, changeFrequency: "weekly" as const, priority: path ? 0.8 : 1 }));
}
