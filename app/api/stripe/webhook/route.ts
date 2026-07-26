import { createHash } from "node:crypto";

import { NextResponse } from "next/server";
import type Stripe from "stripe";

import { getServerEnv } from "@/lib/env";
import { createStripeClient } from "@/lib/stripe/client";
import {
  isRelevantCheckoutEventType,
  processStripeCheckoutEvent,
} from "@/lib/stripe/fulfillment";
import { StripeFulfillmentError } from "@/lib/stripe/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const env = getServerEnv();
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Stripe webhooks are not configured." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing Stripe signature." },
      { status: 400 },
    );
  }

  const rawBody = await request.text();
  const stripe = createStripeClient(env.STRIPE_SECRET_KEY);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid Stripe signature." },
      { status: 400 },
    );
  }

  if (!isRelevantCheckoutEventType(event.type)) {
    return NextResponse.json({ received: true });
  }

  const checkoutSession = event.data.object as Stripe.Checkout.Session;
  try {
    await processStripeCheckoutEvent({
      stripe,
      eventId: event.id,
      eventType: event.type,
      checkoutSessionId: checkoutSession.id,
      payloadSha256: createHash("sha256").update(rawBody).digest("hex"),
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof StripeFulfillmentError
            ? error.code
            : "WEBHOOK_PROCESSING_FAILED",
      },
      { status: error instanceof StripeFulfillmentError ? 400 : 500 },
    );
  }
}
