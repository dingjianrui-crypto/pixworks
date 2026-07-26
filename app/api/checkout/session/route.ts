import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/config";
import { ensureUserProvisioned } from "@/lib/credits/provision-user";
import { db } from "@/lib/db";
import { payments } from "@/lib/db/schema";
import { getServerEnv } from "@/lib/env";
import { createStripeClient } from "@/lib/stripe/client";
import {
  checkoutSessionRequestSchema,
  getCreditPack,
} from "@/lib/stripe/packs";

export const dynamic = "force-dynamic";

function checkoutError(status: number, code: string, message: string) {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return checkoutError(401, "UNAUTHORIZED", "Sign in to purchase credits.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return checkoutError(400, "INVALID_JSON", "Request body must be JSON.");
  }
  const parsed = checkoutSessionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return checkoutError(400, "INVALID_PACK", "Choose a valid credit pack.");
  }

  const env = getServerEnv();
  if (!env.STRIPE_SECRET_KEY) {
    return checkoutError(
      503,
      "CHECKOUT_NOT_CONFIGURED",
      "Checkout is temporarily unavailable.",
    );
  }
  const pack = getCreditPack(parsed.data.packCode, env);
  if (!pack) {
    return checkoutError(
      503,
      "CHECKOUT_NOT_CONFIGURED",
      "Checkout is temporarily unavailable.",
    );
  }

  const stripe = createStripeClient(env.STRIPE_SECRET_KEY);
  try {
    const stripePrice = await stripe.prices.retrieve(pack.stripePriceId);
    if (
      !stripePrice.active ||
      stripePrice.type !== "one_time" ||
      stripePrice.currency !== "usd" ||
      stripePrice.unit_amount !== pack.amountUsdCents
    ) {
      return checkoutError(
        503,
        "CHECKOUT_PRICE_MISMATCH",
        "This credit pack is temporarily unavailable.",
      );
    }
  } catch {
    return checkoutError(
      503,
      "CHECKOUT_PRICE_UNAVAILABLE",
      "This credit pack is temporarily unavailable.",
    );
  }

  await ensureUserProvisioned(userId);
  const [payment] = await db
    .insert(payments)
    .values({
      userId,
      packCode: pack.code,
      amountUsdCents: pack.amountUsdCents,
      credits: pack.credits,
      stripePriceId: pack.stripePriceId,
    })
    .returning({ id: payments.id });

  const origin = new URL(request.url).origin;

  try {
    const checkout = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        managed_payments: { enabled: false },
        line_items: [{ price: pack.stripePriceId, quantity: 1 }],
        client_reference_id: payment.id,
        customer_email: session.user?.email ?? undefined,
        metadata: {
          paymentId: payment.id,
          userId,
          packCode: pack.code,
        },
        payment_intent_data: {
          metadata: {
            paymentId: payment.id,
            userId,
            packCode: pack.code,
          },
        },
        success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/checkout/cancel`,
      },
      {
        idempotencyKey: `checkout:${payment.id}`,
      },
    );

    if (!checkout.url) {
      throw new Error("Stripe did not return a Checkout URL.");
    }

    await db
      .update(payments)
      .set({ stripeCheckoutSessionId: checkout.id })
      .where(eq(payments.id, payment.id));

    return NextResponse.json(
      { url: checkout.url },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const stripeError = error as Error & {
      code?: string;
      requestId?: string;
      statusCode?: number;
      type?: string;
    };
    console.error("Stripe Checkout Session creation failed", {
      paymentId: payment.id,
      name: stripeError.name,
      type: stripeError.type,
      code: stripeError.code,
      statusCode: stripeError.statusCode,
      requestId: stripeError.requestId,
      message: stripeError.message,
    });
    await db
      .update(payments)
      .set({ status: "failed" })
      .where(eq(payments.id, payment.id));
    return checkoutError(
      502,
      "CHECKOUT_CREATION_FAILED",
      "Secure checkout could not be opened. Please try again.",
    );
  }
}
