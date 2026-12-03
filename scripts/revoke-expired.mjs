#!/usr/bin/env node

/**
 * Revoke Expired Pro Memberships
 *
 * Scans Firestore `users` with `plan == "pro"` whose `currentPeriodEnd` has passed.
 * If `DODO_PAYMENTS_API_KEY` is configured and the user has a Dodo `subscriptionId`,
 * it checks Dodo first so an active renewed subscription extends `currentPeriodEnd`
 * instead of being revoked; otherwise it downgrades the user to `plan: "free"`,
 * `status: "expired"`.
 *
 * Usage:
 *   node scripts/revoke-expired.mjs
 *   node scripts/revoke-expired.mjs --dry-run
 */

import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const isDryRun = process.argv.includes("--dry-run");

function getEnv(primary, fallback) {
  return process.env[primary] || process.env[fallback] || "";
}

function normalizePrivateKey(rawKey) {
  let key = rawKey.trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, "\n");
}

function parseDateValue(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    return val.toDate();
  }
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const projectId = getEnv("FIREBASE_ADMIN_PROJECT_ID", "FIREBASE_PROJECT_ID");
const clientEmail = getEnv("FIREBASE_ADMIN_CLIENT_EMAIL", "FIREBASE_CLIENT_EMAIL");
const rawPrivateKey = getEnv("FIREBASE_ADMIN_PRIVATE_KEY", "FIREBASE_PRIVATE_KEY");

if (!projectId || !clientEmail || !rawPrivateKey) {
  console.error(
    "Missing Firebase Admin credentials (FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, FIREBASE_ADMIN_PRIVATE_KEY)."
  );
  process.exit(1);
}

initializeApp({
  credential: cert({
    projectId,
    clientEmail,
    privateKey: normalizePrivateKey(rawPrivateKey),
  }),
});

const db = getFirestore();
const dodoApiKey = process.env.DODO_PAYMENTS_API_KEY || "";
const dodoEnv = process.env.NEXT_PUBLIC_DODO_ENV || "live";
const dodoApiBase =
  dodoEnv === "test" && !dodoApiKey.startsWith("dodo_live_")
    ? "https://test.dodopayments.com"
    : "https://live.dodopayments.com";

async function checkDodoSubscription(subscriptionId) {
  if (!dodoApiKey || !subscriptionId || !subscriptionId.startsWith("sub_")) {
    return null;
  }
  // Skip manual/internal placeholder subscription IDs (e.g. sub_admin_lifetime)
  if (subscriptionId === "sub_admin_lifetime") {
    return null;
  }

  try {
    const res = await fetch(`${dodoApiBase}/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      headers: { Authorization: `Bearer ${dodoApiKey}` },
    });
    if (!res.ok) {
      return null;
    }
    return await res.json();
  } catch (err) {
    console.warn(`Warning: Could not verify Dodo subscription ${subscriptionId}: ${err.message}`);
    return null;
  }
}

async function main() {
  const snapshot = await db.collection("users").where("plan", "==", "pro").get();
  const now = new Date();

  let expiredCount = 0;
  let renewedCount = 0;

  console.log(`Checking ${snapshot.size} Pro user(s) at ${now.toISOString()} (dryRun=${isDryRun})...`);

  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    const expiresAt = parseDateValue(data.currentPeriodEnd);

    if (!expiresAt || expiresAt >= now) {
      continue;
    }

    // Before revoking, verify with Dodo Payments if API key is available
    // in case a renewal succeeded and the webhook was delayed.
    const dodoSub = await checkDodoSubscription(data.subscriptionId);
    const nextBilling = parseDateValue(dodoSub?.next_billing_date);

    if (dodoSub?.status === "active" && nextBilling && nextBilling > now) {
      console.log(
        `User ${docSnap.id} (${data.email || "no-email"}) has active Dodo subscription ${data.subscriptionId} until ${nextBilling.toISOString()}. Syncing renewal.`
      );
      if (!isDryRun) {
        await db.collection("users").doc(docSnap.id).set(
          {
            plan: "pro",
            status: "active",
            currentPeriodEnd: nextBilling.toISOString(),
            cancel_at_period_end: Boolean(dodoSub.cancel_at_next_billing_date),
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      }
      renewedCount++;
      continue;
    }

    console.log(
      `User ${docSnap.id} (${data.email || "no-email"}) expired on ${expiresAt.toISOString()}. Revoking Pro membership.`
    );

    if (!isDryRun) {
      await db.collection("users").doc(docSnap.id).set(
        {
          plan: "free",
          status: "expired",
          cancel_at_period_end: false,
          currentPeriodEnd: null,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }
    expiredCount++;
  }

  console.log(
    `\nCompleted: revoked ${expiredCount} expired user(s), synced ${renewedCount} renewed subscription(s).`
  );
}

main().catch((err) => {
  console.error("Failed to revoke expired subscriptions:", err);
  process.exit(1);
});
