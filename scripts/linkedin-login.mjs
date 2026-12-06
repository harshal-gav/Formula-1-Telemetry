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

  const browser = await chromium.launch({ headless: false, slowMo: 100 });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  await page.goto("https://www.linkedin.com/login", { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});

  console.log("\n🔐 Sign into LinkedIn in the open Chromium window (admin account of Formula 1 Telemetry page).");
  console.log("⏳ Waiting until you reach /feed or /company (or press ENTER in terminal)...\n");

  await Promise.race([
    page
      .waitForURL(
        (u) => {
          const s = u.toString();
          return s.includes("/feed") || s.includes("/company");
        },
        { timeout: 300000 }
      )
      .catch(() => {}),
    new Promise((resolve) => {
      if (process.stdin.isTTY) {
        process.stdin.resume();
        process.stdin.once("data", resolve);
      }
    }),
  ]);

  await page.waitForTimeout(3000).catch(() => {});
  await context.storageState({ path: AUTH_FILE });
  await browser.close();

  console.log(`\n✅ Saved LinkedIn browser session to ${AUTH_FILE}`);
  console.log("Copy its entire JSON contents into GitHub Secret: LINKEDIN_AUTH_JSON\n");
}

main().catch((err) => {
  console.error("❌ Failed:", err.message);
  process.exit(1);
});
