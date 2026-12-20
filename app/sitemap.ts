import { MetadataRoute } from "next";
import { getDynamicGrandPrixList } from "@/lib/grand-prix";
import { PRO_DRIVERS } from "@/lib/drivers";
import { TEAM_PROFILES } from "@/lib/teams";
import { COMPARE_PAIRS } from "@/lib/compare-pairs";
import { ALL_GUIDES_LIST } from "@/lib/guides-meta";

const CANONICAL_BASE_URL = "https://www.formula1telemetry.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const dynamicGPs = getDynamicGrandPrixList();
  const lastSyncDate = new Date();
  const policyDate = new Date("2026-12-20T00:00:00Z");

  // Core indexable hubs (excluding private/auth/gated routes)
  const coreRoutes: MetadataRoute.Sitemap = [
    { url: `${CANONICAL_BASE_URL}`, lastModified: lastSyncDate, changeFrequency: "hourly", priority: 1.0 },
    { url: `${CANONICAL_BASE_URL}/races`, lastModified: lastSyncDate, changeFrequency: "hourly", priority: 0.95 },
    { url: `${CANONICAL_BASE_URL}/standings`, lastModified: lastSyncDate, changeFrequency: "daily", priority: 0.95 },
    { url: `${CANONICAL_BASE_URL}/drivers`, lastModified: lastSyncDate, changeFrequency: "daily", priority: 0.9 },
    { url: `${CANONICAL_BASE_URL}/teams`, lastModified: lastSyncDate, changeFrequency: "weekly", priority: 0.9 },
    { url: `${CANONICAL_BASE_URL}/compare`, lastModified: lastSyncDate, changeFrequency: "weekly", priority: 0.9 },
    { url: `${CANONICAL_BASE_URL}/circuits`, lastModified: lastSyncDate, changeFrequency: "weekly", priority: 0.85 },
    { url: `${CANONICAL_BASE_URL}/guides`, lastModified: lastSyncDate, changeFrequency: "weekly", priority: 0.85 },
    { url: `${CANONICAL_BASE_URL}/pricing`, lastModified: lastSyncDate, changeFrequency: "monthly", priority: 0.8 },
    { url: `${CANONICAL_BASE_URL}/methodology`, lastModified: lastSyncDate, changeFrequency: "monthly", priority: 0.7 },
    { url: `${CANONICAL_BASE_URL}/about`, lastModified: lastSyncDate, changeFrequency: "monthly", priority: 0.65 },
    { url: `${CANONICAL_BASE_URL}/changelog`, lastModified: lastSyncDate, changeFrequency: "weekly", priority: 0.65 },
    { url: `${CANONICAL_BASE_URL}/terms`, lastModified: policyDate, changeFrequency: "monthly", priority: 0.3 },
    { url: `${CANONICAL_BASE_URL}/privacy`, lastModified: policyDate, changeFrequency: "monthly", priority: 0.3 },
    { url: `${CANONICAL_BASE_URL}/cancellation`, lastModified: policyDate, changeFrequency: "monthly", priority: 0.3 },
  ];

  // 24 Programmatic 2027 Grand Prix race pages
  const raceRoutes: MetadataRoute.Sitemap = dynamicGPs
    .filter((gp) => gp.round > 0)
    .map((gp) => ({
      url: `${CANONICAL_BASE_URL}/races/${gp.round}`,
      lastModified: lastSyncDate,
      changeFrequency:
        gp.status === "live" ? "hourly" : gp.status === "completed" ? "monthly" : "daily",
      priority: gp.status === "live" ? 0.95 : 0.85,
    }));

  // 24 Programmatic 2027 Circuit telemetry pages
  const circuitRoutes: MetadataRoute.Sitemap = dynamicGPs
    .filter((gp) => gp.round > 0)
    .map((gp) => ({
      url: `${CANONICAL_BASE_URL}/circuits/${gp.id}`,
      lastModified: lastSyncDate,
      changeFrequency: "monthly",
      priority: 0.75,
    }));

  // 22 Programmatic 2027 Driver profile pages
  const driverRoutes: MetadataRoute.Sitemap = PRO_DRIVERS.map((d) => ({
    url: `${CANONICAL_BASE_URL}/drivers/${d.id}`,
    lastModified: lastSyncDate,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  // 11 Programmatic 2027 Constructor team pages
  const teamRoutes: MetadataRoute.Sitemap = TEAM_PROFILES.map((t) => ({
    url: `${CANONICAL_BASE_URL}/teams/${t.id}`,
    lastModified: lastSyncDate,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  // 20 Programmatic Driver Head-to-Head comparison pages
  const compareRoutes: MetadataRoute.Sitemap = COMPARE_PAIRS.map((p) => ({
    url: `${CANONICAL_BASE_URL}/compare/${p.slug}`,
    lastModified: lastSyncDate,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  // 8 Technical Explainer & 2027 Guides
  const guideRoutes: MetadataRoute.Sitemap = ALL_GUIDES_LIST.map((g) => ({
    url: `${CANONICAL_BASE_URL}/guides/${g.slug}`,
    lastModified: lastSyncDate,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  return [
    ...coreRoutes,
    ...raceRoutes,
    ...circuitRoutes,
    ...driverRoutes,
    ...teamRoutes,
    ...compareRoutes,
    ...guideRoutes,
  ];
}
