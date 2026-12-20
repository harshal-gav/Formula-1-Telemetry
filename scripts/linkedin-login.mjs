#!/usr/bin/env node
/**
 * Interactive LinkedIn Browser Login Helper for Company Page Automation
 * Saves cookies + localStorage into data/linkedin-auth.json for LINKEDIN_AUTH_JSON.
 *
 * Usage:
 *   npm install --no-save playwright && node scripts/linkedin-login.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "data");
const AUTH_FILE = path.join(DATA_DIR, "linkedin-auth.json");

async function main() {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    console.error("❌ Playwright not installed. Run: npm install --no-save playwright");
    process.exit(1);
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const browser = await chromium.launch({
    headless: false,
    slowMo: 100,
    args: ["--disable-blink-features=AutomationControlled"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  });
  const page = await context.newPage();

  await page.goto("https://www.linkedin.com/login", { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});

  console.log("\n🔐 Sign into LinkedIn in the open Chromium window (admin account of Formula 1 Telemetry page).");
  console.log("⏳ Waiting until you reach /feed or /company (or press ENTER in terminal)...\n");

  let onStdinData = null;
  try {
    await Promise.race([
      page
        .waitForURL(
          (u) => {
            const s = u.toString();
            return s.includes("/feed") || s.includes("/company") || s.includes("/mynetwork");
          },
          { timeout: 300000 }
        )
        .catch(() => {}),
      new Promise((resolve) => {
        if (process.stdin.isTTY) {
          onStdinData = resolve;
          process.stdin.resume();
          process.stdin.once("data", onStdinData);
        }
      }),
    ]);
  } finally {
    if (onStdinData) {
      process.stdin.removeListener("data", onStdinData);
      process.stdin.pause();
    }
  }

  await page.waitForTimeout(3000).catch(() => {});
  const rawState = await context.storageState();
  await browser.close();

  // Strip third-party ad-tracker cookies to keep LINKEDIN_AUTH_JSON small and clean for GitHub Secrets
  const linkedinCookies = (rawState.cookies || []).filter((c) =>
    c.domain?.includes("linkedin.com")
  );
  const linkedinOrigins = (rawState.origins || []).filter((o) =>
    o.origin?.includes("linkedin.com")
  );
  const compactState = {
    cookies: linkedinCookies,
    origins: linkedinOrigins,
  };
  fs.writeFileSync(AUTH_FILE, JSON.stringify(compactState));

  const liAtCookie = linkedinCookies.find((c) => c.name === "li_at");
  if (!liAtCookie) {
    console.warn("\n⚠️  Warning: `li_at` session cookie was not found! Login may not have completed.");
  } else {
    console.log(`\n✅ Saved LinkedIn browser session (${linkedinCookies.length} LinkedIn cookies) to ${AUTH_FILE}`);
  }
  console.log("Copy its entire JSON contents into GitHub Secret: LINKEDIN_AUTH_JSON");
  console.log("(Tip: single-line or base64-encoded JSON also works in LINKEDIN_AUTH_JSON, or you can set LINKEDIN_LI_AT to the li_at cookie value.)\n");
}

main().catch((err) => {
  console.error("❌ Failed:", err.message);
  process.exit(1);
});
