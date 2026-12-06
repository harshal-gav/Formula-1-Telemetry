import { MetadataRoute } from "next";

const CANONICAL_BASE_URL = "https://www.formula1telemetry.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/feed/results", "/llms.txt", "/llms-full.txt"],
        disallow: [
          "/api/dodo/",
          "/api/linkedin/",
          "/api/telemetry/",
          "/api/f1/",
          "/account",
          "/dashboard",
          "/login",
          "/signup",
          "/pro/",
        ],
      },
      {
        userAgent: [
          "GPTBot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "PerplexityBot",
          "ClaudeBot",
          "Claude-SearchBot",
          "Google-Extended",
          "Applebot-Extended",
        ],
        allow: ["/", "/api/feed/results", "/llms.txt", "/llms-full.txt"],
        disallow: [
          "/api/dodo/",
          "/api/linkedin/",
          "/api/telemetry/",
          "/api/f1/",
          "/account",
          "/dashboard",
          "/login",
          "/signup",
          "/pro/",
        ],
      },
    ],
    sitemap: `${CANONICAL_BASE_URL}/sitemap.xml`,
    host: CANONICAL_BASE_URL,
  };
}
