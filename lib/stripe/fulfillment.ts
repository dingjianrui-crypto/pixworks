import "server-only";

import { eq, sql } from "drizzle-orm";
import type Stripe from "stripe";
import { z } from "zod";

import { db } from "@/lib/db";
import {
  creditAccounts,
  creditLedger,
  payments,
  stripeEvents,
} from "@/lib/db/schema";
import {
  assertCheckoutSessionMatchesPayment,
  StripeFulfillmentError,
} from "@/lib/stripe/validation";

const paymentIdSchema = z.uuid();

type FulfillmentEventType =
  | "checkout.session.completed"
  | "checkout.session.async_payment_succeeded"
  | "checkout.session.async_payment_failed"
  | "checkout.session.expired";

export async function processStripeCheckoutEvent({
  stripe,
  eventId,
  eventType,
  checkoutSessionId,
  payloadSha256,
}: {
  stripe: Stripe;
  eventId: string;
  eventType: FulfillmentEventType;
  checkoutSessionId: string;
  payloadSha256: string;
}) {
  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, {
    expand: ["line_items"],
  });
  const parsedPaymentId = paymentIdSchema.safeParse(
    session.client_reference_id ?? session.metadata?.paymentId,
  );
  if (!parsedPaymentId.success) {
    throw new StripeFulfillmentError(
      "CHECKOUT_PAYMENT_ID_INVALID",
      "Checkout does not contain a valid payment ID.",
    );
  }

  return db.transaction(async (tx) => {
    const [eventRecord] = await tx
      .insert(stripeEvents)
      .values({
        eventId,
        eventType,
        payloadSha256,
      })
      .onConflictDoUpdate({
        target: stripeEvents.eventId,
        set: {
          attempts: sql`${stripeEvents.attempts} + 1`,
        },
      })
      .returning({ status: stripeEvents.status });

    if (
      eventRecord?.status === "processed" &&
      !eventId.startsWith("reconcile:")
    ) {
      return { duplicate: true, creditsGranted: false };
    }

    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, parsedPaymentId.data))
      .for("update");
    if (!payment) {
      throw new StripeFulfillmentError(
        "PAYMENT_NOT_FOUND",
        "Payment record was not found.",
      );
    }

    const verified = assertCheckoutSessionMatchesPayment(session, payment);

    if (
      eventType === "checkout.session.expired" ||
      eventType === "checkout.session.async_payment_failed"
    ) {
      if (payment.status === "created") {
        await tx
          .update(payments)
          .set({
            status:
              eventType === "checkout.session.expired" ? "expired" : "failed",
            stripePaymentIntentId: verified.paymentIntentId,
          })
          .where(eq(payments.id, payment.id));
      }
      await tx
        .update(stripeEvents)
        .set({
          status: "processed",
          processedAt: new Date(),
          lastErrorCode: null,
        })
        .where(eq(stripeEvents.eventId, eventId));
      return { duplicate: false, creditsGranted: false };
    }

    if (session.payment_status !== "paid") {
      await tx
        .update(stripeEvents)
        .set({
          status: "processed",
          processedAt: new Date(),
          lastErrorCode: null,
        })
        .where(eq(stripeEvents.eventId, eventId));
      return { duplicate: false, creditsGranted: false };
    }

    if (payment.status === "paid") {
      await tx
        .update(stripeEvents)
        .set({
          status: "processed",
          processedAt: new Date(),
          lastErrorCode: null,
        })
        .where(eq(stripeEvents.eventId, eventId));
      return { duplicate: true, creditsGranted: false };
    }

    const [account] = await tx
      .select({ balance: creditAccounts.balance })
      .from(creditAccounts)
      .where(eq(creditAccounts.userId, payment.userId))
      .for("update");
    if (!account) {
      throw new StripeFulfillmentError(
        "CREDIT_ACCOUNT_NOT_FOUND",
        "Credit account was not found.",
      );
    }

    const balanceAfter = account.balance + payment.credits;
    const insertedLedger = await tx
      .insert(creditLedger)
      .values({
        userId: payment.userId,
        type: "purchase",
        amount: payment.credits,
        balanceAfter,
        paymentId: payment.id,
        idempotencyKey: `purchase:${session.id}`,
        metadata: {
          packCode: payment.packCode,
          stripeCheckoutSessionId: session.id,
        },
      })
      .onConflictDoNothing({
        target: creditLedger.idempotencyKey,
      })
      .returning({ id: creditLedger.id });

    if (insertedLedger.length > 0) {
      await tx
        .update(creditAccounts)
        .set({
          balance: balanceAfter,
          version: sql`${creditAccounts.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(creditAccounts.userId, payment.userId));
    }

    await tx
      .update(payments)
      .set({
        status: "paid",
        stripePaymentIntentId: verified.paymentIntentId,
        paidAt: new Date(),
      })
      .where(eq(payments.id, payment.id));
    await tx
      .update(stripeEvents)
      .set({
        status: "processed",
        processedAt: new Date(),
        lastErrorCode: null,
      })
      .where(eq(stripeEvents.eventId, eventId));

    return {
      duplicate: insertedLedger.length === 0,
      creditsGranted: insertedLedger.length > 0,
    };
  });
}

export const relevantCheckoutEventTypes = new Set<FulfillmentEventType>([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]);

export function isRelevantCheckoutEventType(
  eventType: string,
): eventType is FulfillmentEventType {
  return relevantCheckoutEventTypes.has(eventType as FulfillmentEventType);
}
