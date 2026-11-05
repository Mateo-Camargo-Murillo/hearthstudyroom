import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL?.replace(/\/$/, "") || "http://127.0.0.1:3457";
  return ["", "/study", "/pricing", "/dashboard", "/privacy", "/terms", "/subscription-policy", "/contact", "/login", "/signup"].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: "weekly",
    priority: path === "" ? 1 : 0.6,
  }));
}
