import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: "https://n0ro.com/",
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://n0ro.com/verify",
      lastModified,
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: "https://n0ro.com/demo",
      lastModified,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    {
      url: "https://n0ro.com/data",
      lastModified,
      changeFrequency: "weekly",
      priority: 0.5,
    },
  ];
}
