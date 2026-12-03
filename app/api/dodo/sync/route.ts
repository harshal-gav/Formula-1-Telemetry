import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

interface DodoSubscriptionItem {
  subscription_id: string;
  status: string;
  product_id?: string;
  next_billing_date?: string;
  cancel_at_next_billing_date?: boolean;
  created_at?: string;
  customer?: {
    customer_id?: string;
    email?: string;
  };
  metadata?: Record<string, string>;
}

/**
 * Authenticated endpoint that verifies whether the current user has an active
 * subscription in Dodo Payments and syncs it to Firestore if a webhook was delayed.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = authHeader.split("Bearer ")[1];
    const decodedToken = await getAdminAuth().verifyIdToken(token);
    const uid = decodedToken.uid;
    const userEmail = decodedToken.email?.toLowerCase();

    const db = getAdminDb();
    const userRef = db.collection("users").doc(uid);
    const userSnap = await userRef.get();
    const userData = userSnap.data();

    const hasValidExistingPeriod = userData?.currentPeriodEnd
      ? new Date(userData.currentPeriodEnd) > new Date()
      : true;

    if (userData?.plan === "pro" && userData?.status === "active" && hasValidExistingPeriod) {
      return NextResponse.json({ synced: true, isPro: true, source: "firestore" });
    }

    const apiKey = process.env.DODO_PAYMENTS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ synced: false, isPro: false, reason: "Missing Dodo API key" });
    }

    const env = process.env.NEXT_PUBLIC_DODO_ENV || "live";
    const isLive = env === "live" || apiKey.startsWith("dodo_live_");
    const apiBase = isLive ? "https://live.dodopayments.com" : "https://test.dodopayments.com";

    // Look up customer by verified email first so sync scales to any subscriber count
    let items: DodoSubscriptionItem[] = [];
    if (userEmail) {
      const custRes = await fetch(
        `${apiBase}/customers?email=${encodeURIComponent(userEmail)}`,
        {
          headers: { Authorization: `Bearer ${apiKey}` },
          cache: "no-store",
        }
      );
      if (custRes.ok) {
        const custJson = await custRes.json();
        const customers: Array<{ customer_id?: string }> = Array.isArray(custJson?.items)
          ? custJson.items
          : [];
        for (const cust of customers) {
          if (!cust.customer_id) continue;
          const subRes = await fetch(
            `${apiBase}/subscriptions?customer_id=${encodeURIComponent(cust.customer_id)}&status=active`,
            {
              headers: { Authorization: `Bearer ${apiKey}` },
              cache: "no-store",
            }
          );
          if (subRes.ok) {
            const subJson = await subRes.json();
            if (Array.isArray(subJson?.items)) {
              items.push(...subJson.items);
            }
          }
        }
      }
    }

    // Fallback: scan recent active subscriptions by metadata.uid
    if (items.length === 0) {
      const subRes = await fetch(`${apiBase}/subscriptions?status=active&page_size=50`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: "no-store",
      });

      if (!subRes.ok) {
        console.warn("[Dodo Sync] Failed to list subscriptions:", subRes.status);
        return NextResponse.json({ synced: false, isPro: false });
      }

      const subJson = await subRes.json();
      items = Array.isArray(subJson?.items) ? subJson.items : [];
    }

    const matchingSub = items.find((sub) => {
      if (sub.status !== "active") return false;
      const meta = sub.metadata || {};
      if (meta.uid === uid || meta.userId === uid || meta.metadata_uid === uid) return true;
      if (userEmail && sub.customer?.email?.toLowerCase() === userEmail) return true;
      return false;
    });

    if (!matchingSub) {
      return NextResponse.json({ synced: false, isPro: false });
    }

    const currentPeriodEnd =
      matchingSub.next_billing_date && new Date(matchingSub.next_billing_date) > new Date()
        ? new Date(matchingSub.next_billing_date).toISOString()
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await userRef.set(
      {
        uid,
        ...(decodedToken.email && { email: decodedToken.email }),
        plan: "pro",
        status: "active",
        subscriptionId: matchingSub.subscription_id,
        customerId: matchingSub.customer?.customer_id || null,
        productId: matchingSub.product_id || null,
        currentPeriodEnd,
        cancel_at_period_end: Boolean(matchingSub.cancel_at_next_billing_date),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return NextResponse.json({
      synced: true,
      isPro: true,
      source: "dodo_api",
      subscriptionId: matchingSub.subscription_id,
    });
  } catch (err: any) {
    console.error("[Dodo Sync] Unexpected error:", err.message);
    return NextResponse.json({ error: "Sync failed", details: err.message }, { status: 500 });
  }
}
