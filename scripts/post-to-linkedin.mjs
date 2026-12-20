#!/usr/bin/env node
/**
 * Automated LinkedIn Promoter for Formula 1 Telemetry
 * Promotes formula1telemetry.com across BOTH:
 *   1. Your personal LinkedIn profile (`urn:li:person:<LINKEDIN_PERSON_ID>`)
 *   2. The Formula 1 Telemetry LinkedIn Company Page (`urn:li:organization:<LINKEDIN_ORG_ID>` via REST API
 *      and/or Playwright browser session via `LINKEDIN_AUTH_JSON` + `LINKEDIN_COMPANY_URL` / `LINKEDIN_ORG_ID`)
 *
 * Usage:
 *   node scripts/post-to-linkedin.mjs --dry-run
 *   node scripts/post-to-linkedin.mjs --short --dry-run
 *   node scripts/post-to-linkedin.mjs --personal-only
 *   node scripts/post-to-linkedin.mjs --company-only
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(ROOT_DIR, ".env"));
loadEnvFile(path.join(ROOT_DIR, ".env.local"));

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const IS_SHORT = args.includes("--short");
const IS_LONG = !IS_SHORT;
const PERSONAL_ONLY = args.includes("--personal-only") || process.env.LINKEDIN_TARGET === "personal";
const COMPANY_ONLY = args.includes("--company-only") || process.env.LINKEDIN_TARGET === "company";
const THEME_IDX_ARG = args.indexOf("--theme");
const FORCED_THEME_INDEX =
  THEME_IDX_ARG !== -1 && args[THEME_IDX_ARG + 1] !== undefined
    ? Number.parseInt(args[THEME_IDX_ARG + 1], 10)
    : null;

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const SITE_URL = "https://www.formula1telemetry.com";

const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-flash-latest",
  "gemini-2.5-flash-lite",
  "gemini-2.5-pro",
];

const DEFAULT_HASHTAGS = [
  "#Formula1",
  "#F1",
  "#F1Telemetry",
  "#Motorsports",
  "#DataAnalytics",
  "#F12026",
  "#GrandPrix",
  "#RaceStrategy",
];

const CREATIVE_THEMES = [
  {
    name: "Speed, Throttle & Braking Telemetry Overlays",
    ctaLabel: "Explore free 2026 race telemetry & standings:",
    ctaUrl: SITE_URL,
    hookExamples: [
      "Want to see the exact meter where an F1 driver brakes later or gets back on throttle earlier? Formula1Telemetry.com puts pitwall telemetry in your browser! 🏎️📊⚡",
    ],
    angle:
      "Fans watch Grand Prix broadcasts without seeing where lap time is actually won. Formula 1 Telemetry overlays high-frequency ECU Speed, Throttle %, Brake load, Gear, and RPM traces for any two drivers side-by-side.",
  },
  {
    name: "Head-to-Head Teammate & Championship Rivals",
    ctaLabel: "Compare 2026 F1 drivers head-to-head:",
    ctaUrl: `${SITE_URL}/compare`,
    hookExamples: [
      "Who carries more apex speed in 2026 - Kimi Antonelli, Max Verstappen, Lewis Hamilton, or Lando Norris? Check real telemetry deltas on Formula1Telemetry.com! 🔥🏁📈",
    ],
    angle:
      "Teammate telemetry removes car differences and exposes pure driver braking confidence and throttle aggression. Compare 2026 rivals and teammates directly on Formula1Telemetry.com.",
  },
  {
    name: "Live Timing Console, 24 Mini-Sectors & Track Map",
    ctaLabel: "Check the live 2026 F1 calendar & timing center:",
    ctaUrl: `${SITE_URL}/races`,
    hookExamples: [
      "Broadcast timing only shows 3 sectors - real F1 race engineers track 24 purple and green mini-sectors live on Formula1Telemetry.com! ⏱️🟣🚀",
    ],
    angle:
      "Follow Grand Prix weekends with a real-time pitwall timing console featuring 24 micro-sectors per lap, tyre age tracking, pit lane windows, GPS track positions, Race Control flags, and team radio.",
  },
  {
    name: "Tyre Degradation Curves & Undercut Strategy",
    ctaLabel: "Read our F1 tyre degradation & undercut guides:",
    ctaUrl: `${SITE_URL}/guides/tyre-degradation-models-explained`,
    hookExamples: [
      "Why does a 1-lap undercut overtake cars on track? See how Soft, Medium, and Hard tyre degradation curves work on Formula1Telemetry.com! 🔴🟡🏁",
    ],
    angle:
      "Understand mechanical wear vs thermal cliffs, fuel-corrected lap decay, pit transit deltas, and how strategists time race-winning undercuts and overcuts.",
  },
  {
    name: "2026 Constructors, Active Aero & Race Predictor",
    ctaLabel: "View all 11 2026 F1 constructors & live standings:",
    ctaUrl: `${SITE_URL}/teams`,
    hookExamples: [
      "From Mercedes and Ferrari to newcomers Audi and Cadillac - analyze all 11 constructors and 2026 F1 telemetry specs on Formula1Telemetry.com! 🏆⚙️🔥",
    ],
    angle:
      "Explore 2026 chassis specs, 50/50 hybrid electrical MGU-K active aerodynamics, championship standings, and 10,000-run Monte Carlo race win probabilities.",
  },
  {
    name: "60fps Live Circuit GPS Map & Session Replay Tower",
    ctaLabel: "Follow every 2026 Grand Prix live at the top of:",
    ctaUrl: `${SITE_URL}/pro/live-timing`,
    hookExamples: [
      "Watch all 22 F1 cars glide smoothly at 60fps around every circuit corner alongside live SSE mini-sectors and Race Control on Formula1Telemetry.com! 🏎️💨🗺️",
    ],
    angle:
      "Track live car positions along authentic GPS circuit layouts, inspect pit window deltas, replay any lap at up to 4x speed, and stream driver team radio clips.",
  },
];

async function fetchLiveF1Context() {
  const fallback = {
    season: 2026,
    leaderName: "Andrea Kimi Antonelli",
    leaderTeam: "Mercedes",
    leaderPoints: 427,
    p2Name: "Max Verstappen",
    p2Points: 316,
    p1Constructor: "Mercedes",
    p1ConstructorPts: 709,
    focusRaceName: "Abu Dhabi Grand Prix",
    focusRound: 23,
    focusStatusDetail: "2026 Championship Season Finale at Yas Marina Circuit",
    latestWinnerName: "Andrea Kimi Antonelli",
    latestWinnerRace: "Qatar Grand Prix",
  };

  try {
    const res = await fetch(`${SITE_URL}/api/feed/results`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return fallback;
    const data = await res.json();

    const d1 = data?.standings?.drivers?.[0];
    const d2 = data?.standings?.drivers?.[1];
    const c1 = data?.standings?.constructors?.[0];
    const races = Array.isArray(data?.races) ? data.races : [];
    const liveOrUpcoming =
      races.find((r) => r.status === "live") ||
      races.find((r) => r.status === "upcoming") ||
      races[races.length - 1];
    const completed = races.filter((r) => r.status === "completed" && r.winner);
    const lastCompleted = completed[completed.length - 1];

    return {
      season: data?.season || 2026,
      leaderName: d1?.name || fallback.leaderName,
      leaderTeam: d1?.constructor || fallback.leaderTeam,
      leaderPoints: d1?.points ?? fallback.leaderPoints,
      p2Name: d2?.name || fallback.p2Name,
      p2Points: d2?.points ?? fallback.p2Points,
      p1Constructor: c1?.name || fallback.p1Constructor,
      p1ConstructorPts: c1?.points ?? fallback.p1ConstructorPts,
      focusRaceName: liveOrUpcoming?.name || fallback.focusRaceName,
      focusRound: liveOrUpcoming?.round || fallback.focusRound,
      focusStatusDetail:
        liveOrUpcoming?.weekendDetail ||
        liveOrUpcoming?.circuit ||
        fallback.focusStatusDetail,
      latestWinnerName: lastCompleted?.winner || fallback.latestWinnerName,
      latestWinnerRace: lastCompleted?.name || fallback.latestWinnerRace,
    };
  } catch {
    return fallback;
  }
}

function buildPrompt(theme, f1Context, isLong, randomSalt) {
  const lengthRule = isLong ? "1100 to 1450 characters" : "750 to 950 characters";

  return `You are a Formula 1 race engineer, motorsport content creator, and SaaS founder writing a high-engagement LinkedIn post for Formula1Telemetry.com.

Write an ENGAGING, EMOJI-RICH LinkedIn post (${lengthRule}) highlighting both the free paddock analytics and the $9.99/month Pro Telemetry Suite on Formula1Telemetry.com.

LIVE ${f1Context.season} F1 CONTEXT TO WEAVE IN ACCURATELY:
- Championship Leader: ${f1Context.leaderName} driving for ${f1Context.leaderTeam} with ${f1Context.leaderPoints} pts, ahead of ${f1Context.p2Name} with ${f1Context.p2Points} pts
- Constructors Leader: ${f1Context.p1Constructor} with ${f1Context.p1ConstructorPts} pts
- Latest Race Result: ${f1Context.latestWinnerName} won the ${f1Context.latestWinnerRace}
- Current Spotlight Round: Round ${f1Context.focusRound} ${f1Context.focusRaceName} - ${f1Context.focusStatusDetail}

TODAY'S CONTENT ANGLE:
- Topic: ${theme.name}
- Core Insight: ${theme.angle}
- Example First Line Style: ${theme.hookExamples[0]}
(Variety key: ${randomSalt} - do not output this number)

STRUCTURE TO FOLLOW:
1. FIRST LINE: Single punchy hook containing "Formula1Telemetry.com" and Formula 1 telemetry / 2026 F1 insight plus 2-3 emojis. NO URLs in line 1.
2. CONTEXT PARAGRAPH: Reference live ${f1Context.season} championship battle or Round ${f1Context.focusRound} ${f1Context.focusRaceName} so F1 fans stop scrolling.
3. 3-4 SHORT SCANNABLE VALUE PILLARS (emoji + UPPERCASE LABEL + colon + insight):
   - Free tier value: 23-round calendar, live standings, qualifying grids, 11 constructors, driver vs driver pace comparisons
   - Pro tier value for $9.99/month: Live Timing Console with 24 mini-sectors, dual-driver ECU speed/throttle/brake overlays, tyre degradation curves, session replay tower, and AI Monte Carlo race predictor
4. DETERMINISTIC ACTION LINKS (preserve exact URLs on their own lines):
${theme.ctaLabel}
${theme.ctaUrl}

⚡ Unlock Pro Telemetry & Live Timing:
${SITE_URL}/pricing
5. HASHTAGS: End with 8 F1 hashtags.

STRICT FORMATTING RULES FOR LINKEDIN API:
- NEVER use parentheses inside post copy. Use dashes - or commas instead. LinkedIn API truncates on parentheses.
- NEVER use Markdown formatting like **bold**, *italics*, backticks, [links], or HTML brackets < >.
- Generous blank lines between paragraphs for mobile readability.
- Output strictly inside delimiters:
===POST_START===
[Post text here]
===POST_END===`;
}

function buildDeterministicFallbackPost(theme, f1Context) {
  return `${theme.hookExamples[0]}

The ${f1Context.season} Formula 1 championship battle is razor sharp - ${f1Context.leaderName} leads with ${f1Context.leaderPoints} pts ahead of ${f1Context.p2Name} at ${f1Context.p2Points} pts, while ${f1Context.p1Constructor} sets the constructors benchmark at ${f1Context.p1ConstructorPts} pts. Following ${f1Context.latestWinnerName}'s victory at the ${f1Context.latestWinnerRace}, all eyes turn to Round ${f1Context.focusRound} ${f1Context.focusRaceName}. 🏁⚡

Here is what engineers and F1 fans explore inside Formula1Telemetry.com: 👇🏎️

📊 DUAL-DRIVER TELEMETRY OVERLAYS: Compare Speed, Throttle %, Brake pressure, Gear shifts, and Time Delta meter by meter across qualifying and race laps. 🔥

⏱️ LIVE TIMING & 24 MINI-SECTORS: Track purple and green segment splits, tyre stint ages, GPS car locations, Race Control flags, and team radio clips in one pitwall view. 🟣🎧

🛞 TYRE STRATEGY & RACE PREDICTOR: Model Soft, Medium, and Hard compound degradation curves, undercut windows, and 10,000-run Monte Carlo finishing probabilities. 🎯

🌍 FREE PADDOCK ACCESS INCLUDED: Full 23-round calendar, qualifying grids, all 11 constructors including Audi and Cadillac, and head-to-head driver comparisons - zero account required! 🚀

Go deeper with Pro Telemetry & Live Timing for just $9.99/month - built directly for motorsport fans and data enthusiasts. 🔓💎

${theme.ctaLabel}
${theme.ctaUrl}

⚡ Unlock Pro Telemetry & Live Timing:
${SITE_URL}/pricing

${DEFAULT_HASHTAGS.join(" ")}`;
}

function sanitizeForLinkedIn(text) {
  let safe = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 - $2");
  safe = safe.replace(/[*_~<>`[\]()]/g, "");
  safe = safe.replace(/\r/g, "");
  return safe.trim();
}

function enforceLinksAndTags(text, theme) {
  let cleaned = text.replace(/https?:\/\/[^\s\n]*/gi, "");

  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const bodyLines = [];
  const extractedTags = [];

  for (const line of lines) {
    if (line.startsWith("#")) {
      const tags = line.match(/#[a-zA-Z0-9_]+/g);
      if (tags) extractedTags.push(...tags);
      continue;
    }
    const lower = line.toLowerCase();
    const cleanHeader = lower.replace(/^[^a-z0-9]+/, "");
    const ctaClean = theme.ctaLabel.toLowerCase().replace(/^[^a-z0-9]+/, "");
    if (
      lower === "formula1telemetry.com" ||
      cleanHeader.startsWith("unlock pro telemetry") ||
      cleanHeader.startsWith(ctaClean.slice(0, 20))
    ) {
      continue;
    }
    bodyLines.push(line);
  }

  if (bodyLines.length === 0 || !/formula1telemetry\.com/i.test(bodyLines[0])) {
    bodyLines.unshift(theme.hookExamples[0]);
  }

  const linksBlock = `${theme.ctaLabel}\n${theme.ctaUrl}\n\n⚡ Unlock Pro Telemetry & Live Timing:\n${SITE_URL}/pricing`;
  const tags = Array.from(new Set([...extractedTags, ...DEFAULT_HASHTAGS])).slice(0, 8);

  return sanitizeForLinkedIn(`${bodyLines.join("\n\n")}\n\n${linksBlock}\n\n${tags.join(" ")}`);
}

async function generatePost(f1Context) {
  const idx =
    FORCED_THEME_INDEX !== null && Number.isFinite(FORCED_THEME_INDEX)
      ? Math.abs(FORCED_THEME_INDEX) % CREATIVE_THEMES.length
      : (Math.floor(Date.now() / 86400000) + new Date().getUTCHours()) % CREATIVE_THEMES.length;
  const theme = CREATIVE_THEMES[idx];
  const salt = Math.floor(Math.random() * 900000 + 100000);

  if (!GEMINI_API_KEY) {
    console.log(`ℹ️  GEMINI_API_KEY not set - using live-data F1 template for "${theme.name}".`);
    return enforceLinksAndTags(buildDeterministicFallbackPost(theme, f1Context), theme);
  }

  const prompt = buildPrompt(theme, f1Context, IS_LONG, salt);

  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`   Trying Gemini ${model} (attempt ${attempt}/2, topic: "${theme.name}")...`);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.85,
                topP: 0.95,
                maxOutputTokens: 2048,
              },
            }),
          }
        );

        if (!res.ok) {
          const errText = await res.text();
          console.warn(`   ⚠️ Gemini ${model} HTTP ${res.status}: ${errText.slice(0, 140)}`);
          if ((res.status === 429 || res.status === 503) && attempt < 2) {
            await new Promise((r) => setTimeout(r, 4000));
            continue;
          }
          break;
        }

        const data = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        let post = rawText.trim();
        if (post.includes("===POST_START===")) {
          post = post.split("===POST_START===")[1];
          if (post.includes("===POST_END===")) {
            post = post.split("===POST_END===")[0];
          }
        }
        post = post.replace(/===+POST_START===+/gi, "").replace(/===+POST_END===+/gi, "").trim();

        if (post.length >= 200) {
          return enforceLinksAndTags(post, theme);
        }
      } catch (err) {
        console.warn(`   ⚠️ Gemini ${model} error: ${err.message}`);
      }
    }
  }

  console.warn("⚠️ Gemini exhausted - falling back to deterministic 2026 F1 template.");
  return enforceLinksAndTags(buildDeterministicFallbackPost(theme, f1Context), theme);
}

async function postToLinkedInRest(text, authorUrn, accessToken) {
  const safeText = sanitizeForLinkedIn(text);
  const payload = {
    author: authorUrn,
    commentary: safeText,
    visibility: "PUBLIC",
    distribution: {
      feedDistribution: "MAIN_FEED",
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };

  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
      "LinkedIn-Version": "202608",
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 201 || res.status === 200) {
    const postId = res.headers.get("x-restli-id") || res.headers.get("x-linkedin-id") || "published";
    return { success: true, postId };
  }

  const errBody = await res.text();
  throw new Error(`LinkedIn API HTTP ${res.status}: ${errBody}`);
}

function getConfiguredAccounts() {
  const accounts = [];
  const addAccount = (label, token, personId, orgId) => {
    if (!token || (!personId && !orgId)) return;
    accounts.push({ label, token, personId, orgId });
  };

  addAccount(
    "Primary Account",
    process.env.LINKEDIN_ACCESS_TOKEN,
    process.env.LINKEDIN_PERSON_ID,
    process.env.LINKEDIN_ORG_ID
  );

  let idx = 2;
  while (process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`]) {
    addAccount(
      `Account ${idx}`,
      process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`],
      process.env[`LINKEDIN_PERSON_ID_${idx}`],
      process.env[`LINKEDIN_ORG_ID_${idx}`]
    );
    idx++;
  }

  return accounts;
}

const DEFAULT_COMPANY_PAGES = [
  {
    name: "Formula 1 Telemetry",
    slug: "formula-1-telemetry",
    orgId: "145437498",
    adminUrl: "https://www.linkedin.com/company/145437498/admin/page-posts/published/",
    dashboardUrl: "https://www.linkedin.com/company/145437498/admin/dashboard/",
    feedAdminUrl: "https://www.linkedin.com/company/145437498/admin/feed/",
  },
];

function resolveCompanyPages(excludedOrgIds = new Set()) {
  const pages = [];
  const seenKeys = new Set();

  const addPage = (page) => {
    const dedupeKey = page.orgId || page.slug || page.baseUrl || page.adminUrl;
    if (seenKeys.has(dedupeKey)) return;
    if (page.orgId && excludedOrgIds.has(page.orgId)) return;
    seenKeys.add(dedupeKey);
    pages.push(page);
  };

  const customUrls = (process.env.LINKEDIN_COMPANY_URL || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const url of customUrls) {
    const trimmed = url.replace(/\/+$/, "");
    const match = trimmed.match(/^(https?:\/\/[^/]+\/company\/([^/]+))(\/admin(?:\/.*)?)?$/i);
    const baseUrl = match ? match[1] : trimmed;
    const slugOrId = match ? match[2] : trimmed.split("/").pop();
    const hasAdminSubpath = Boolean(match?.[3] && match[3].length > "/admin".length);
    const inferredOrgId = /^\d+$/.test(slugOrId)
      ? slugOrId
      : slugOrId.toLowerCase() === "formula-1-telemetry"
        ? "145437498"
        : null;

    addPage({
      name: `Company Page (${slugOrId})`,
      slug: slugOrId,
      orgId: inferredOrgId,
      baseUrl,
      adminUrl: hasAdminSubpath ? `${trimmed}/` : `${baseUrl}/admin/page-posts/published/`,
      dashboardUrl: `${baseUrl}/admin/dashboard/`,
      feedAdminUrl: `${baseUrl}/admin/feed/`,
      adminRootUrl: `${baseUrl}/admin/`,
    });
  }

  const orgIdSources = [
    process.env.LINKEDIN_COMPANY_ORG_IDS,
    process.env.LINKEDIN_ORG_ID,
    process.env.LINKEDIN_ORG_ID_2,
    process.env.LINKEDIN_ORG_ID_3,
  ]
    .filter(Boolean)
    .join(",");

  const orgIds = orgIdSources
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const id of orgIds) {
    addPage({
      name: `Formula 1 Telemetry Page (${id})`,
      slug: id,
      orgId: id,
      baseUrl: `https://www.linkedin.com/company/${id}`,
      adminUrl: `https://www.linkedin.com/company/${id}/admin/page-posts/published/`,
      dashboardUrl: `https://www.linkedin.com/company/${id}/admin/dashboard/`,
      feedAdminUrl: `https://www.linkedin.com/company/${id}/admin/feed/`,
      adminRootUrl: `https://www.linkedin.com/company/${id}/admin/`,
    });
  }

  if (pages.length === 0 && customUrls.length === 0 && orgIds.length === 0) {
    for (const def of DEFAULT_COMPANY_PAGES) {
      addPage({
        ...def,
        baseUrl: `https://www.linkedin.com/company/${def.orgId}`,
        adminRootUrl: `https://www.linkedin.com/company/${def.orgId}/admin/`,
      });
    }
  }

  return pages;
}

function getRawPlaywrightAuthConfig() {
  return {
    envAuth: process.env.LINKEDIN_AUTH_JSON || process.env.LINKEDIN_AUTH_DATA || "",
    envLiAt: process.env.LINKEDIN_LI_AT || "",
    localAuthPath: path.join(ROOT_DIR, "data/linkedin-auth.json"),
  };
}

function hasPlaywrightAuthConfigured() {
  const { envAuth, envLiAt, localAuthPath } = getRawPlaywrightAuthConfig();
  return Boolean(envAuth.trim() || envLiAt.trim() || fs.existsSync(localAuthPath));
}

function normalizeCookieSameSite(cookie) {
  if (!cookie || typeof cookie !== "object" || cookie.sameSite === undefined) {
    return cookie;
  }
  const lower = String(cookie.sameSite).trim().toLowerCase();
  let sameSite = cookie.sameSite;
  if (lower === "strict") sameSite = "Strict";
  else if (lower === "lax" || lower === "unspecified") sameSite = "Lax";
  else if (lower === "none" || lower === "no_restriction") sameSite = "None";
  return sameSite === cookie.sameSite ? cookie : { ...cookie, sameSite };
}

function parseAuthStorageState(rawAuth) {
  const trimmed = rawAuth.trim();
  const tryParse = (text) => {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.cookies)) {
      throw new Error("Storage state JSON must contain a cookies array");
    }
    const normalizedCookies = parsed.cookies.map(normalizeCookieSameSite);
    const liAtCookies = normalizedCookies.filter(
      (c) => c?.name === "li_at" && c?.value && typeof c.domain === "string" && c.domain.includes("linkedin.com")
    );
    if (liAtCookies.length === 0) {
      throw new Error("Auth storage state JSON does not contain a LinkedIn `li_at` cookie.");
    }
    const nowSec = Date.now() / 1000;
    const activeLiAt = liAtCookies.some((c) => !c.expires || c.expires <= 0 || c.expires > nowSec);
    if (!activeLiAt) {
      throw new Error("LinkedIn `li_at` cookie inside storage state is expired.");
    }
    return { ...parsed, cookies: normalizedCookies };
  };

  try {
    return tryParse(trimmed);
  } catch (jsonErr) {
    if (!trimmed.startsWith("{")) {
      try {
        const decoded = Buffer.from(trimmed, "base64").toString("utf8");
        return tryParse(decoded);
      } catch {
        // Fall through to throw original error
      }
    }
    throw new Error(`Invalid LINKEDIN_AUTH_JSON format: ${jsonErr.message}`);
  }
}

function buildStorageStateFromLiAt(liAtToken) {
  const cleaned = liAtToken.trim().replace(/^li_at=/i, "").replace(/^["']|["']$/g, "");
  const expires = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;
  return {
    cookies: [
      {
        name: "li_at",
        value: cleaned,
        domain: ".www.linkedin.com",
        path: "/",
        expires,
        httpOnly: true,
        secure: true,
        sameSite: "None",
      },
    ],
    origins: [],
  };
}

function hydrateAuthSession() {
  const { envAuth, envLiAt, localAuthPath } = getRawPlaywrightAuthConfig();
  const dataDir = path.dirname(localAuthPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (envAuth.trim()) {
    const parsed = parseAuthStorageState(envAuth);
    fs.writeFileSync(localAuthPath, JSON.stringify(parsed));
    return localAuthPath;
  }

  if (envLiAt.trim()) {
    const state = buildStorageStateFromLiAt(envLiAt);
    fs.writeFileSync(localAuthPath, JSON.stringify(state));
    return localAuthPath;
  }

  if (!fs.existsSync(localAuthPath)) {
    return null;
  }

  // Validate existing local auth file (e.g. copied from data/linkedin-auth.json)
  parseAuthStorageState(fs.readFileSync(localAuthPath, "utf8"));
  return localAuthPath;
}

async function saveDebugScreenshot(page, label) {
  try {
    const debugDir = path.join(ROOT_DIR, "artifacts/linkedin-debug");
    if (!fs.existsSync(debugDir)) {
      fs.mkdirSync(debugDir, { recursive: true });
    }
    const safeLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const outPath = path.join(debugDir, `${safeLabel}-${Date.now()}.png`);
    await page.screenshot({ path: outPath, fullPage: false });
    console.error(`   📸 Saved debug screenshot: ${path.relative(ROOT_DIR, outPath)}`);
  } catch (err) {
    console.warn(`   ⚠️ Could not capture debug screenshot: ${err.message}`);
  }
}

async function resolveStealthUserAgent(browser) {
  const probeContext = await browser.newContext();
  try {
    const probePage = await probeContext.newPage();
    const rawUa = await probePage.evaluate(() => navigator.userAgent);
    return rawUa.replace(/HeadlessChrome\//g, "Chrome/");
  } finally {
    await probeContext.close().catch(() => {});
  }
}

function isAuthWallUrl(url) {
  if (!url) return false;
  if (/\/(login|authwall|checkpoint|uas\/login|challenge|check|signup)(\/|\?|$)/i.test(url)) {
    return true;
  }
  return /^https:\/\/(www\.)?linkedin\.com\/?(\?.*)?$/i.test(url);
}

async function assertLinkedInAuthenticated(page, contextLabel) {
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  const currentUrl = page.url();
  if (currentUrl.includes("/checkpoint/") || currentUrl.includes("/challenge")) {
    throw new Error(
      `LinkedIn security checkpoint triggered on ${contextLabel} (${currentUrl}). Datacenter IPs often trigger verification; re-run \`npm run linkedin:login\` or use official Community Management API (w_organization_social).`
    );
  }
  const hasLoginForm =
    (await page
      .locator('input#username, form[action*="login"], a[href*="/login"]:text-is("Sign in")')
      .count()
      .catch(() => 0)) > 0;
  if (isAuthWallUrl(currentUrl) || hasLoginForm) {
    throw new Error(
      `LinkedIn Playwright session expired on ${contextLabel} (${currentUrl}). Re-run \`npm run linkedin:login\` and update LINKEDIN_AUTH_JSON.`
    );
  }
}

async function dismissBlockingOverlays(page) {
  const dismissSelectors = [
    'button[action-type="ACCEPT"]',
    'button[data-control-name="ga-cookie.consent.accept.v4"]',
    'button:text-is("Accept")',
    'button:text-is("Got it")',
    'button:text-is("Not now")',
  ];

  for (const selector of dismissSelectors) {
    try {
      const btn = page.locator(selector).first();
      if (await btn.isVisible()) {
        await btn.click({ timeout: 1500 });
        await page.waitForTimeout(300);
      }
    } catch {
      // Ignore non-critical overlays
    }
  }

  try {
    const dialogs = page.locator('[role="dialog"], .artdeco-modal');
    const count = await dialogs.count();
    for (let i = 0; i < count; i++) {
      const dialog = dialogs.nth(i);
      const isComposer =
        (await dialog.locator('[contenteditable="true"], [role="textbox"], div.ql-editor').count()) > 0;
      if (isComposer) continue;

      const closeBtn = dialog
        .locator('button[aria-label="Dismiss"], button[data-test-modal-close-btn], button[aria-label="Close"]')
        .first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(300);
      }
    }
  } catch {
    // Ignore non-critical overlays
  }
}

async function clickFirstVisible(locators, timeoutMs = 4000) {
  for (const locator of locators) {
    const candidate = locator.filter({ visible: true }).first();
    try {
      await candidate.waitFor({ state: "visible", timeout: timeoutMs });
      await candidate.click();
      return true;
    } catch {
      // Try next locator
    }
  }
  return false;
}

async function waitForComposerEditor(page, timeoutMs = 8000) {
  const editor = page
    .locator(
      '.share-box-v2__modal div.ql-editor[contenteditable="true"], .share-box-v2__modal div[role="textbox"][contenteditable="true"], [role="dialog"] div.ql-editor[contenteditable="true"], [role="dialog"] div[role="textbox"][contenteditable="true"]'
    )
    .filter({ visible: true })
    .first();

  try {
    await editor.waitFor({ state: "visible", timeout: timeoutMs });
    return editor;
  } catch {
    return null;
  }
}

async function openCompanyPostComposer(page, target) {
  const candidateUrls = Array.from(
    new Set([target.adminUrl, target.dashboardUrl, target.feedAdminUrl, target.adminRootUrl].filter(Boolean))
  );

  for (const url of candidateUrls) {
    console.log(`   ↳ Navigating to ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
    await assertLinkedInAuthenticated(page, target.name);

    const landedUrl = page.url();
    if (!landedUrl.includes("/admin")) {
      console.warn(
        `   ⚠️ Redirected to non-admin URL (${landedUrl}); account may lack Admin permissions on ${target.name}.`
      );
    }

    await dismissBlockingOverlays(page);

    // Strategy 1: Direct "Start a post" / "Create a post" trigger on the Company Admin feed/posts page
    const clickedDirect = await clickFirstVisible(
      [
        page.getByRole("button", { name: /^(start|create|share)(?: a)? post/i }),
        page.locator("button.share-box-feed-entry__trigger"),
        page.locator('[role="button"]:has-text("Start a post"), [role="button"]:has-text("Create a post")'),
      ],
      6000
    );
    if (clickedDirect) {
      const editor = await waitForComposerEditor(page, 8000);
      if (editor) return editor;
    }

    // Strategy 2: "Create" button in Company Admin toolbar/sidebar -> "Start a post" option
    const clickedCreate = await clickFirstVisible(
      [
        page.getByRole("button", { name: /^create$/i }),
        page.locator('button:text-is("Create"), a:text-is("Create"), [role="button"]:text-is("Create"), button[aria-label="Create"]'),
      ],
      4000
    );
    if (clickedCreate) {
      await page.waitForTimeout(800);
      const immediateEditor = await waitForComposerEditor(page, 2000);
      if (immediateEditor) return immediateEditor;

      const clickedMenuOption = await clickFirstVisible(
        [
          page.getByRole("menuitem", { name: /^(start|create)(?: a)? post/i }),
          page.getByRole("button", { name: /^(start|create)(?: a)? post/i }),
          page.locator('[role="dialog"] button:has-text("Start a post"), [role="menu"] :text-is("Start a post")'),
          page.getByText("Start a post", { exact: true }),
          page.getByText("Create a post", { exact: true }),
        ],
        4000
      );
      if (clickedMenuOption) {
        const editor = await waitForComposerEditor(page, 8000);
        if (editor) return editor;
      }
    }
  }

  const visibleControls = await page
    .evaluate(() =>
      Array.from(document.querySelectorAll('button, a[role="button"], [role="button"]'))
        .filter((el) => el.offsetParent !== null)
        .map((el) => (el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " "))
        .filter(Boolean)
        .slice(0, 20)
    )
    .catch(() => []);
  console.warn(`   🔎 Visible controls at failure (${page.url()}): ${JSON.stringify(visibleControls)}`);

  throw new Error(
    `Could not open "Start a post" composer on ${target.name} (last URL: ${page.url()})`
  );
}

async function enterComposerText(page, editor, cleanText) {
  await editor.click();
  const lines = cleanText.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > 0) {
      await page.keyboard.insertText(lines[i]);
    }
    if (i < lines.length - 1) {
      await page.keyboard.press("Enter");
    }
  }
  await page.waitForTimeout(800);

  let enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || "").trim().length);
  if (enteredLength < Math.min(50, cleanText.length)) {
    await editor.fill(cleanText);
    await page.waitForTimeout(800);
    enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || "").trim().length);
  }
  if (enteredLength < Math.min(50, cleanText.length)) {
    throw new Error(`Editor text verification failed (entered ${enteredLength} chars)`);
  }
}

async function publishInComposerModal(page, editor, cleanText, targetName, options = {}) {
  const submitTimeoutMs = options.submitTimeoutMs ?? 25000;
  const modal = editor.locator(
    'xpath=ancestor::*[@role="dialog" or contains(@class, "share-box-v2__modal")][1]'
  );

  await enterComposerText(page, editor, cleanText);
  await editor
    .evaluate((el) => el.dispatchEvent(new Event("input", { bubbles: true })))
    .catch(() => {});

  const postBtn = modal
    .locator('button.share-actions__primary-action, button[aria-label="Post"]')
    .or(modal.getByRole("button", { name: /^post$/i }))
    .filter({ visible: true })
    .first();

  await postBtn.waitFor({ state: "visible", timeout: 8000 });

  // Wait up to 8s for Post button to enable (LinkedIn may momentarily disable while fetching link preview)
  let enabled = false;
  for (let w = 0; w < 16; w++) {
    const isEnabled = await postBtn
      .evaluate((btn) => !btn.disabled && btn.getAttribute("aria-disabled") !== "true")
      .catch(() => false);
    if (isEnabled) {
      enabled = true;
      break;
    }
    if (w === 5) {
      await page.keyboard.press("Space");
      await page.keyboard.press("Backspace");
    }
    await page.waitForTimeout(500);
  }
  if (!enabled) {
    throw new Error(`Post button remained disabled for ${targetName}`);
  }

  const shareApiFailures = [];
  const onResponse = (res) => {
    const req = res.request();
    const url = res.url();
    if (
      req.method() === "POST" &&
      (url.includes("/voyager/api/contentcreation/") ||
        url.includes("/normShares") ||
        url.includes("/ugcPosts")) &&
      res.status() >= 400
    ) {
      shareApiFailures.push(`${res.status()} ${url}`);
    }
  };
  page.on("response", onResponse);

  try {
    await postBtn.click();

    const pollIntervalMs = 500;
    const maxSteps = Math.max(1, Math.ceil(submitTimeoutMs / pollIntervalMs));
    let isPublished = false;
    let publishError = null;

    for (let step = 0; step < maxSteps; step++) {
      await page.waitForTimeout(pollIntervalMs);
      const editorVisible = await editor.isVisible().catch(() => false);
      const feedback = await page
        .evaluate(() => {
          const alerts = Array.from(
            document.querySelectorAll(".artdeco-toast-item, .artdeco-inline-feedback, [role=\"alert\"]")
          )
            .map((a) => (a.innerText || "").trim())
            .filter(Boolean);
          const hasSuccess = alerts.some((t) =>
            /(post successful|shared|published|view post)/i.test(t)
          );
          const errorText = alerts.find((t) =>
            /(something went wrong|couldn't share|failed|unable to)/i.test(t)
          );
          return { hasSuccess, errorText: errorText || null };
        })
        .catch(() => ({ hasSuccess: false, errorText: null }));

      if (feedback.errorText) {
        publishError = feedback.errorText;
        break;
      }
      if (feedback.hasSuccess || !editorVisible) {
        isPublished = true;
        break;
      }
    }

    if (publishError) {
      throw new Error(
        `LinkedIn displayed error alert on ${targetName}: ${publishError}`
      );
    }
    if (!isPublished) {
      const details = shareApiFailures.join("; ");
      throw new Error(
        `Post submission did not close composer modal for ${targetName}${details ? ` (${details})` : ""}`
      );
    }
  } finally {
    page.off("response", onResponse);
  }

  if (shareApiFailures.length > 0) {
    throw new Error(`LinkedIn web share API returned error: ${shareApiFailures.join(", ")}`);
  }
}

async function postCompanyPagesWithPlaywright(postText, companyPages) {
  if (companyPages.length === 0) {
    console.log("ℹ️  Skipping Playwright Company Page step: no remaining company pages to publish.");
    return { successCount: 0, failures: [] };
  }

  let authFile;
  try {
    authFile = hydrateAuthSession();
  } catch (err) {
    console.error(`❌ ${err.message}`);
    return { successCount: 0, failures: [err.message] };
  }

  if (!authFile) {
    console.log("ℹ️  Skipping Playwright Company Page step: no LINKEDIN_AUTH_JSON, LINKEDIN_LI_AT, or data/linkedin-auth.json found.");
    return { successCount: 0, failures: [] };
  }

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    const msg = "Playwright is not installed. Run `npm install playwright` to use browser-session page posting.";
    console.warn(`⚠️  ${msg}`);
    return { successCount: 0, failures: [msg] };
  }

  const hasHeadedFlag = args.includes("--headed") || process.env.HEADED === "true";
  const isHeadless = !hasHeadedFlag;
  const browser = await chromium.launch({
    headless: isHeadless,
    slowMo: isHeadless ? 30 : 80,
    args: [
      "--disable-blink-features=AutomationControlled",
      ...(isHeadless ? ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] : []),
    ],
  });

  let successCount = 0;
  const failures = [];
  try {
    const stealthUa = await resolveStealthUserAgent(browser);
    const context = await browser.newContext({
      storageState: authFile,
      viewport: { width: 1280, height: 800 },
      locale: "en-US",
      userAgent: stealthUa,
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });

    const page = await context.newPage();

    try {
      await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded", timeout: 30000 });
      await assertLinkedInAuthenticated(page, "LinkedIn Feed");
    } catch (err) {
      console.error(`❌ ${err.message}`);
      await saveDebugScreenshot(page, "feed-auth-failed");
      failures.push(err.message);
      return { successCount: 0, failures };
    }

    const cleanText = sanitizeForLinkedIn(postText);

    for (let i = 0; i < companyPages.length; i++) {
      const target = companyPages[i];
      if (i > 0) await page.waitForTimeout(10000);
      try {
        console.log(`\n🏢 Posting via Playwright to ${target.name}...`);
        const editor = await openCompanyPostComposer(page, target);
        await publishInComposerModal(page, editor, cleanText, target.name);
        console.log(`   ✅ Published to ${target.name}`);
        successCount++;
      } catch (err) {
        const msg = `${target.name}: ${err.message}`;
        console.error(`   ❌ Failed ${msg}`);
        await saveDebugScreenshot(page, `company-${target.slug || i}`);
        failures.push(msg);
        try {
          await page.keyboard.press("Escape");
          const discardBtn = page.locator('button:text-is("Discard"), button:has-text("Discard")').first();
          if (await discardBtn.isVisible().catch(() => false)) {
            await discardBtn.click();
          }
        } catch {
          // Ignore modal cleanup errors
        }
      }
    }

    await context.storageState({ path: authFile }).catch(() => {});
  } finally {
    await browser.close().catch(() => {});
  }

  return { successCount, failures };
}

function isMissingOrganizationPermissionError(err) {
  const msg = err?.message || String(err || "");
  return (
    msg.includes("403") ||
    msg.includes("ACCESS_DENIED") ||
    msg.includes("Organization Or Events permissions") ||
    (msg.includes("400") && /organization/i.test(msg) && /permission/i.test(msg))
  );
}

async function main() {
  console.log(`\n🏎️  Formula 1 Telemetry LinkedIn Auto-Poster (${new Date().toISOString()})`);
  console.log("═".repeat(65));

  const f1Context = await fetchLiveF1Context();
  console.log(
    `📡 Live 2026 F1 Context: P1 ${f1Context.leaderName} (${f1Context.leaderPoints} pts) | ${f1Context.focusRaceName} R${f1Context.focusRound}`
  );

  const postText = await generatePost(f1Context);
  console.log("\n📄 Generated LinkedIn Post:");
  console.log("─".repeat(65));
  console.log(postText);
  console.log("─".repeat(65));
  console.log(`Length: ${postText.length} chars`);

  const accounts = getConfiguredAccounts();
  const companyPages = resolveCompanyPages();
  const hasAuthJson = hasPlaywrightAuthConfigured();
  const hasConfiguredOrgId = accounts.some((acc) => Boolean(acc.orgId));

  if (DRY_RUN) {
    console.log("\n✅ DRY RUN COMPLETE (nothing published).");
    console.log("Configured Targets:");
    if (!COMPANY_ONLY) {
      for (const acc of accounts) {
        if (acc.personId) console.log(`  • Personal Profile REST (${acc.label}): urn:li:person:${acc.personId}`);
      }
    }
    if (!PERSONAL_ONLY) {
      for (const acc of accounts) {
        if (acc.orgId) {
          for (const oid of acc.orgId.split(",").map((s) => s.trim()).filter(Boolean)) {
            console.log(`  • Company Page REST (${acc.label}): urn:li:organization:${oid}`);
          }
        }
      }
      if (hasAuthJson && companyPages.length > 0) {
        let sessionStatus = "PRESENT";
        try {
          hydrateAuthSession();
        } catch (err) {
          sessionStatus = `INVALID/EXPIRED (${err.message})`;
        }
        for (const p of companyPages) {
          console.log(`  • Company Page Playwright (${sessionStatus}): ${p.name} (${p.adminUrl})`);
        }
      }
    }
    if (accounts.length === 0 && !hasAuthJson) {
      console.log("  ⚠️ No LinkedIn credentials found yet. Add LINKEDIN_ACCESS_TOKEN / LINKEDIN_PERSON_ID / LINKEDIN_ORG_ID (or LINKEDIN_AUTH_JSON) to .env or GitHub Secrets.");
    }
    return;
  }

  let personalPublished = 0;
  let companyPublished = 0;
  const publishedOrgIds = new Set();
  const companyErrors = [];

  for (const acc of accounts) {
    const targets = [];
    if (!COMPANY_ONLY && acc.personId) {
      targets.push({ label: `${acc.label} Personal Profile`, urn: `urn:li:person:${acc.personId}`, orgId: null });
    }
    if (!PERSONAL_ONLY && acc.orgId) {
      for (const oid of acc.orgId.split(",").map((s) => s.trim()).filter(Boolean)) {
        if (!publishedOrgIds.has(oid)) {
          targets.push({ label: `${acc.label} Formula 1 Telemetry Page`, urn: `urn:li:organization:${oid}`, orgId: oid });
        }
      }
    }

    let orgPermissionDeniedForAccount = false;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (target.orgId && (publishedOrgIds.has(target.orgId) || orgPermissionDeniedForAccount)) continue;
      if (i > 0) await new Promise((r) => setTimeout(r, 8000));
      try {
        console.log(`\n📤 Posting via LinkedIn REST API to ${target.label} (${target.urn})...`);
        const res = await postToLinkedInRest(postText, target.urn, acc.token);
        console.log(`   ✅ Published! Post ID: ${res.postId}`);
        if (target.orgId) {
          companyPublished++;
          publishedOrgIds.add(target.orgId);
        } else {
          personalPublished++;
        }
      } catch (err) {
        const isMissingOrgScope = Boolean(target.orgId && isMissingOrganizationPermissionError(err));
        if (isMissingOrgScope) {
          orgPermissionDeniedForAccount = true;
          if (hasAuthJson) {
            console.warn(
              `   ⚠️ REST publish skipped for ${target.label}: OAuth token lacks w_organization_social (Community Management API). Falling back to Playwright browser session.`
            );
          } else {
            console.warn(
              `   ⚠️ REST publish denied for ${target.label}: OAuth token lacks w_organization_social (Community Management API). Authorize with ?org=1 / \`npm run linkedin:auth -- --org\` once approved, or configure LINKEDIN_AUTH_JSON.`
            );
          }
        } else {
          console.error(`   ❌ REST publish failed for ${target.label}: ${err.message}`);
        }
        if (target.orgId) {
          companyErrors.push(
            isMissingOrgScope
              ? `${target.label}: REST token lacks w_organization_social (Community Management API).`
              : `${target.label}: ${err.message}`
          );
        }
      }
    }
  }

  // Publish any remaining Company Pages via Playwright when browser session auth is configured
  const remainingCompanyPages = resolveCompanyPages(publishedOrgIds);
  if (!PERSONAL_ONLY && hasAuthJson && remainingCompanyPages.length > 0) {
    const pwResult = await postCompanyPagesWithPlaywright(postText, remainingCompanyPages);
    companyPublished += pwResult.successCount;
    companyErrors.push(...pwResult.failures);
  }

  const totalPublished = personalPublished + companyPublished;
  const companyTargeted = !PERSONAL_ONLY && (hasAuthJson || hasConfiguredOrgId || COMPANY_ONLY);

  if (totalPublished === 0) {
    console.error("\n❌ No LinkedIn posts were published. Check secrets/tokens.");
    process.exit(1);
  }

  if (companyTargeted && companyPublished === 0) {
    console.error(
      `\n❌ Company Page publishing failed (0 company posts published; ${personalPublished} personal post(s) succeeded).`
    );
    if (companyErrors.length > 0) {
      console.error("   Details:");
      for (const err of companyErrors) {
        console.error(`   - ${err}`);
      }
    }
    process.exit(1);
  }

  console.log(
    `\n🎉 Successfully published to ${totalPublished} LinkedIn destination(s) (${personalPublished} personal, ${companyPublished} company)!`
  );
}

export {
  assertLinkedInAuthenticated,
  buildStorageStateFromLiAt,
  isMissingOrganizationPermissionError,
  openCompanyPostComposer,
  parseAuthStorageState,
  publishInComposerModal,
  resolveCompanyPages,
  sanitizeForLinkedIn,
};

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule) {
  main().catch((err) => {
    console.error("❌ Fatal error:", err);
    process.exit(1);
  });
}
