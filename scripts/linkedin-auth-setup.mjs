#!/usr/bin/env node
/**
 * LinkedIn OAuth2 Setup Helper for Formula 1 Telemetry
 *
 * Usage:
 *   node scripts/linkedin-auth-setup.mjs
 *
 * Requires LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in .env / env.
 * Add https://www.formula1telemetry.com/api/linkedin/callback as an Authorized Redirect URL in LinkedIn Developer Portal.
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

for (const file of [".env", ".env.local"]) {
  const p = path.join(ROOT_DIR, file);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const idx = line.indexOf("=");
    if (idx === -1 || line.trim().startsWith("#")) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

const CLIENT_ID = process.env.LINKEDIN_CLIENT_ID;
const CLIENT_SECRET = process.env.LINKEDIN_CLIENT_SECRET;
const REDIRECT_URI =
  process.env.LINKEDIN_REDIRECT_URI || "https://www.formula1telemetry.com/api/linkedin/callback";
const SCOPES = process.argv.includes("--org")
  ? "openid profile w_member_social w_organization_social r_organization_admin"
  : "openid profile w_member_social";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("\n❌ Missing LINKEDIN_CLIENT_ID or LINKEDIN_CLIENT_SECRET in .env / .env.local");
  process.exit(1);
}

const state = Math.random().toString(36).slice(2);
const authUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("client_id", CLIENT_ID);
authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
authUrl.searchParams.set("scope", SCOPES);
authUrl.searchParams.set("state", state);

console.log("\n🔑 Formula 1 Telemetry LinkedIn OAuth Setup");
console.log("═".repeat(60));
console.log("\n1. Open this URL in your browser:\n\n" + authUrl.toString() + "\n");
console.log("2. Authorize LinkedIn access and copy the full redirected URL containing ?code=...\n");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question("3. Paste the full redirect URL here: ", async (pasted) => {
  rl.close();
  try {
    const parsed = new URL(pasted.trim());
    const code = parsed.searchParams.get("code");
    if (!code) throw new Error("Missing authorization code in URL");

    const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      }).toString(),
    });

    if (!tokenRes.ok) {
      throw new Error(`HTTP ${tokenRes.status}: ${await tokenRes.text()}`);
    }

    const tokenData = await tokenRes.json();
    let memberId = "unknown";
    try {
      const meRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (meRes.ok) {
        const me = await meRes.json();
        memberId = me.sub || "unknown";
      }
    } catch {}

    const orgIds = [];
    try {
      const aclRes = await fetch(
        "https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED",
        {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "X-Restli-Protocol-Version": "2.0.0",
            "LinkedIn-Version": "202608",
          },
        }
      );
      if (aclRes.ok) {
        const aclData = await aclRes.json();
        for (const el of aclData.elements || []) {
          const match = String(el.organization || "").match(/urn:li:organization:(\d+)/);
          if (match) orgIds.push(match[1]);
        }
      }
    } catch {}

    console.log("\n✅ LinkedIn OAuth Success!");
    console.log(`LINKEDIN_ACCESS_TOKEN=${tokenData.access_token}`);
    console.log(`LINKEDIN_PERSON_ID=${memberId}`);
    if (orgIds.length > 0) {
      console.log(`LINKEDIN_ORG_ID=${orgIds.join(",")}`);
    } else if (process.argv.includes("--org")) {
      console.log(
        "ℹ️  No administered organizations returned (ensure Community Management API is enabled in LinkedIn Developer Portal)."
      );
    }
    console.log(`Expires in ~${Math.round((tokenData.expires_in || 5184000) / 86400)} days\n`);
  } catch (err) {
    console.error("\n❌ Failed:", err.message);
    process.exit(1);
  }
});
