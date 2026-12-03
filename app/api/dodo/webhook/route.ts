import { NextRequest, NextResponse } from "next/server";
import { Webhook } from "svix";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

interface DodoServicePeriod {
  subscription_id?: string;
  starts_at?: string;
  ends_at?: string;
}

interface DodoWebhookEvent {
  business_id?: string;
  type: string;
  timestamp: string;
  data: {
    subscription_id?: string;
    payment_id?: string;
    checkout_session_id?: string;
    refund_id?: string;
    dispute_id?: string;
    status?: string;
    total_amount?: number;
    amount?: number;
    currency?: string;
    is_partial?: boolean;
    reason?: string | null;
    remarks?: string | null;
    error_code?: string | null;
    error_message?: string | null;
    customer?: {
      customer_id?: string;
      email?: string;
      name?: string;
    };
    product_id?: string;
    price_id?: string;
    next_billing_date?: string;
    current_period_end?: string;
    service_periods?: DodoServicePeriod[];
    trial_end?: string | null;
    cancel_at_next_billing_date?: boolean;
    metadata?: Record<string, string>;
  };
}

export async function POST(req: NextRequest) {
  const secret = process.env.DODO_WEBHOOK_SECRET || process.env.DODO_PAYMENTS_WEBHOOK_SECRET;

  if (!secret) {
    console.error("DODO_WEBHOOK_SECRET is not configured");
    return NextResponse.json(
      { error: "Webhook secret missing from environment" },
      { status: 500 }
    );
  }

  // 1. Extract raw body text and headers for Svix signature verification
  const rawBody = await req.text();
  const headers = {
    "webhook-id": req.headers.get("webhook-id") || req.headers.get("svix-id") || "",
    "webhook-timestamp": req.headers.get("webhook-timestamp") || req.headers.get("svix-timestamp") || "",
    "webhook-signature": req.headers.get("webhook-signature") || req.headers.get("svix-signature") || "",
  };

  if (!headers["webhook-signature"] || !headers["webhook-id"]) {
    return NextResponse.json(
      { error: "Missing required webhook signature headers" },
      { status: 400 }
    );
  }

  // 2. Cryptographic signature verification
  let event: DodoWebhookEvent;
  try {
    const wh = new Webhook(secret);
    event = wh.verify(rawBody, headers) as DodoWebhookEvent;
  } catch (err: any) {
    console.error("Dodo webhook signature verification failed:", err.message);
    return NextResponse.json(
      { error: "Invalid cryptographic signature" },
      { status: 401 }
    );
  }

  // 3. Process verified event with Firestore Admin
  try {
    const db = getAdminDb();
    const eventType = event.type;
    const data = event.data || {};
    const metadata = data.metadata || {};

    // 4-Tier UID resolution:
    // A) From session/checkout metadata
    let uid = metadata.uid || metadata.metadata_uid || metadata.userId;

    // B) From existing subscription ID (critical for recurring renewals & cancellation webhooks)
    if (!uid && data.subscription_id) {
      try {
        const subQuery = await db
          .collection("users")
          .where("subscriptionId", "==", data.subscription_id)
          .limit(1)
          .get();

        if (!subQuery.empty) {
          uid = subQuery.docs[0].id;
          console.log(`[Dodo Webhook] Found user by subscriptionId ${data.subscription_id}: ${uid}`);
        }
      } catch (err: any) {
        console.warn("[Dodo Webhook] Query by subscriptionId failed:", err.message);
      }
    }

    // C) From customer email in Firestore users collection
    const customerEmail = data.customer?.email || metadata.email || metadata.metadata_email;
    if (!uid && customerEmail) {
      try {
        const usersQuery = await db
          .collection("users")
          .where("email", "==", customerEmail)
          .limit(1)
          .get();

        if (!usersQuery.empty) {
          uid = usersQuery.docs[0].id;
          console.log(`[Dodo Webhook] Found user by Firestore email ${customerEmail}: ${uid}`);
        }
      } catch (err: any) {
        console.warn("[Dodo Webhook] Query by Firestore email failed:", err.message);
      }
    }

    // D) From Firebase Auth email lookup (covers cases where user doc wasn't created or lacks email)
    if (!uid && customerEmail) {
      try {
        const userRecord = await getAdminAuth().getUserByEmail(customerEmail);
        uid = userRecord.uid;
        console.log(`[Dodo Webhook] Found user by Firebase Auth email ${customerEmail}: ${uid}`);
      } catch (err: any) {
        console.warn("[Dodo Webhook] Firebase Auth lookup by email failed:", err.message);
      }
    }

    if (!uid) {
      console.warn(
        "[Dodo Webhook] Event received without matching user UID:",
        eventType,
        data.subscription_id,
        customerEmail
      );
      return NextResponse.json(
        { warning: "User not found for subscription event", eventType },
        { status: 200 }
      );
    }

    const userRef = db.collection("users").doc(uid);

    // Compute expiration date from next_billing_date, current_period_end, service_periods, or now + 30 days
    const computeExpiresAt = (): string => {
      const candidates = [
        data.next_billing_date,
        data.current_period_end,
        data.service_periods?.[0]?.ends_at,
      ];
      const now = new Date();
      for (const candidate of candidates) {
        if (candidate) {
          const parsed = new Date(candidate);
          if (!Number.isNaN(parsed.getTime()) && parsed > now) {
            return parsed.toISOString();
          }
        }
      }
      return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    };

    const grantProPayload = (currentPeriodEnd: string) => ({
      uid,
      ...(customerEmail && { email: customerEmail }),
      plan: "pro" as const,
      status: "active" as const,
      ...(data.subscription_id && { subscriptionId: data.subscription_id }),
      ...(data.customer?.customer_id && { customerId: data.customer.customer_id }),
      ...(data.product_id && { productId: data.product_id }),
      currentPeriodEnd,
      cancel_at_period_end: false,
      updatedAt: new Date().toISOString(),
    });

    const revokePro = async (status: "cancelled" | "expired" | "past_due" | "on_hold", clearPeriodEnd: boolean) => {
      await userRef.set(
        {
          plan: "free",
          status,
          cancel_at_period_end: false,
          ...(clearPeriodEnd && { currentPeriodEnd: null }),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    };

    let auditDocId = data.payment_id || `${data.subscription_id || uid}_${Date.now()}`;

    switch (eventType) {
      case "payment.succeeded": {
        if (data.status && data.status !== "succeeded") {
          console.warn(`[Dodo Webhook] Ignoring payment.succeeded with non-succeeded status '${data.status}'`);
          break;
        }
        const currentPeriodEnd = computeExpiresAt();
        await userRef.set(grantProPayload(currentPeriodEnd), { merge: true });
        auditDocId = data.payment_id || `pmt_${Date.now()}`;
        console.log(`[Dodo Webhook] payment.succeeded -> Activated Pro for ${uid} (until ${currentPeriodEnd})`);
        break;
      }

      case "subscription.active":
      case "subscription.renewed": {
        // CRITICAL: Only grant Pro access when subscription status is actually 'active'
        if (data.status === "active") {
          const currentPeriodEnd = computeExpiresAt();
          await userRef.set(grantProPayload(currentPeriodEnd), { merge: true });
          auditDocId = data.subscription_id || `${uid}_${eventType}_${Date.now()}`;
          console.log(`[Dodo Webhook] ${eventType} -> Activated/Renewed Pro for ${uid} (until ${currentPeriodEnd})`);
        } else {
          console.warn(
            `[Dodo Webhook] Ignoring ${eventType} for ${data.subscription_id} because status is '${data.status}'`
          );
        }
        break;
      }

      case "subscription.unpaused":
      case "subscription.plan_changed": {
        auditDocId = `${data.subscription_id || uid}_${eventType}`;
        if (data.status === "active") {
          const currentPeriodEnd = computeExpiresAt();
          await userRef.set(grantProPayload(currentPeriodEnd), { merge: true });
          console.log(`[Dodo Webhook] ${eventType} -> Active Pro for ${uid} (until ${currentPeriodEnd})`);
        }
        break;
      }

      case "subscription.updated": {
        const subStatus = data.status;
        auditDocId = `${data.subscription_id || uid}_updated_${Date.now()}`;
        console.log(`[Dodo Webhook] Subscription updated for ${uid} -> status: ${subStatus}`);

        const userSnap = await userRef.get();
        const userData = userSnap.data();
        const isCurrentSub = !userData?.subscriptionId || !data.subscription_id || userData.subscriptionId === data.subscription_id;

        if (subStatus === "active") {
          const currentPeriodEnd = computeExpiresAt();
          await userRef.set(grantProPayload(currentPeriodEnd), { merge: true });
        } else if (subStatus === "failed" && isCurrentSub) {
          await revokePro("past_due", true);
        } else if (subStatus === "expired" && isCurrentSub) {
          await revokePro("expired", true);
        } else if (subStatus === "cancelled" && isCurrentSub) {
          const now = new Date();
          const hasValidExpiry = userData?.currentPeriodEnd && new Date(userData.currentPeriodEnd) > now;
          if (hasValidExpiry && data.cancel_at_next_billing_date) {
            await userRef.set(
              { cancel_at_period_end: true, updatedAt: new Date().toISOString() },
              { merge: true }
            );
          } else {
            await revokePro("cancelled", true);
          }
        }
        break;
      }

      case "subscription.cancelled":
      case "subscription.expired":
      case "subscription.failed": {
        auditDocId = `${data.subscription_id || uid}_${eventType}`;
        const userSnap = await userRef.get();
        const userData = userSnap.data();

        // Ignore if user already has a different active subscription
        if (userData?.subscriptionId && data.subscription_id && userData.subscriptionId !== data.subscription_id) {
          console.log(
            `[Dodo Webhook] Ignoring ${eventType} for ${data.subscription_id}; user ${uid} has ${userData.subscriptionId}`
          );
          break;
        }

        if (eventType === "subscription.cancelled") {
          const now = new Date();
          const hasValidExpiry = userData?.currentPeriodEnd && new Date(userData.currentPeriodEnd) > now;
          if (hasValidExpiry && data.cancel_at_next_billing_date) {
            await userRef.set(
              { cancel_at_period_end: true, updatedAt: new Date().toISOString() },
              { merge: true }
            );
            console.log(
              `[Dodo Webhook] Scheduled cancel_at_period_end for ${uid}; access remains until ${userData.currentPeriodEnd}`
            );
          } else {
            await revokePro("cancelled", true);
            console.log(`[Dodo Webhook] Revoked Pro access immediately on cancellation for ${uid}`);
          }
        } else if (eventType === "subscription.expired") {
          await revokePro("expired", true);
          console.log(`[Dodo Webhook] Subscription expired for ${uid}; Pro access revoked.`);
        } else {
          await revokePro("past_due", true);
          console.log(`[Dodo Webhook] Subscription failed for ${uid}; Pro access revoked.`);
        }
        break;
      }

      case "payment.failed":
      case "payment.cancelled": {
        const pmtStatus = eventType.split(".")[1];
        auditDocId = data.payment_id || `pmt_${pmtStatus}_${Date.now()}`;
        const userSnap = await userRef.get();
        const userData = userSnap.data();

        const matchesCurrentSub =
          !userData?.subscriptionId ||
          (data.subscription_id && userData.subscriptionId === data.subscription_id);

        if (matchesCurrentSub) {
          const now = new Date();
          const hasValidExpiry = userData?.currentPeriodEnd && new Date(userData.currentPeriodEnd) > now;
          if (!hasValidExpiry || userData?.status === "past_due") {
            await revokePro("past_due", true);
            console.log(`[Dodo Webhook] Revoked Pro access for ${uid} due to ${eventType}`);
          } else {
            await userRef.set(
              { status: "past_due", updatedAt: new Date().toISOString() },
              { merge: true }
            );
          }
        }
        break;
      }

      case "subscription.on_hold":
      case "subscription.paused":
      case "subscription.past_due": {
        auditDocId = `${data.subscription_id || uid}_${eventType}`;
        const userSnap = await userRef.get();
        const userData = userSnap.data();

        if (!userData?.subscriptionId || !data.subscription_id || userData.subscriptionId === data.subscription_id) {
          const now = new Date();
          const hasValidExpiry = userData?.currentPeriodEnd && new Date(userData.currentPeriodEnd) > now;
          const mappedStatus = eventType === "subscription.on_hold" ? "on_hold" : "past_due";

          if (!hasValidExpiry || eventType === "subscription.paused") {
            await revokePro(mappedStatus, eventType === "subscription.paused");
          } else {
            await userRef.set(
              { status: mappedStatus, updatedAt: new Date().toISOString() },
              { merge: true }
            );
          }
        }
        break;
      }

      case "refund.succeeded": {
        auditDocId = data.refund_id || `ref_${Date.now()}`;
        if (!data.is_partial) {
          await revokePro("cancelled", true);
          console.log(`[Dodo Webhook] Revoked Pro access for ${uid} due to full refund.`);
        }
        break;
      }

      case "dispute.opened":
      case "dispute.lost":
      case "dispute.accepted": {
        auditDocId = data.dispute_id || `disp_${Date.now()}`;
        await revokePro("cancelled", true);
        console.log(`[Dodo Webhook] Revoked Pro access for ${uid} due to ${eventType}.`);
        break;
      }

      case "payment.processing":
      case "abandoned_checkout.detected":
      case "abandoned_checkout.recovered":
      case "dunning.started":
      case "dunning.recovered": {
        const entityId =
          data.payment_id || data.subscription_id || data.checkout_session_id || `audit_${Date.now()}`;
        auditDocId = `${entityId}_${eventType}`;
        break;
      }

      default:
        console.log(`[Dodo Webhook] Unhandled event type: ${eventType}`);
    }

    // 4. Record transaction in Firestore audit collection
    try {
      await db.collection("dodo_transactions").doc(auditDocId).set(
        {
          uid,
          eventType,
          subscriptionId: data.subscription_id || null,
          paymentId: data.payment_id || null,
          status: data.status || eventType.split(".")[1] || "processed",
          amount: data.total_amount ?? data.amount ?? null,
          currency: data.currency || null,
          errorCode: data.error_code || null,
          errorMessage: data.error_message || null,
          timestamp: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (auditErr: any) {
      console.warn("[Dodo Webhook] Audit log write warning:", auditErr.message);
    }

    return NextResponse.json({ success: true, eventType });
  } catch (dbErr: any) {
    console.error("Error updating Firestore from Dodo webhook:", dbErr);
    return NextResponse.json(
      { error: "Database update failed", details: dbErr.message },
      { status: 500 }
    );
  }
}
