import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/+$/, "");
  return {
    rules: { userAgent: "*", allow: "/" },
    host: new URL(siteUrl).host,
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
