import type Stripe from "stripe";

import type { Payment } from "@/lib/db/schema";

export class StripeFulfillmentError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "StripeFulfillmentError";
  }
}

function paymentIntentId(session: Stripe.Checkout.Session) {
  if (typeof session.payment_intent === "string") {
    return session.payment_intent;
  }
  return session.payment_intent?.id ?? null;
}

export function assertCheckoutSessionMatchesPayment(
  session: Stripe.Checkout.Session,
  payment: Payment,
) {
  if (
    session.id !== payment.stripeCheckoutSessionId ||
    session.client_reference_id !== payment.id ||
    session.metadata?.paymentId !== payment.id ||
    session.metadata?.userId !== payment.userId ||
    session.metadata?.packCode !== payment.packCode
  ) {
    throw new StripeFulfillmentError(
      "CHECKOUT_REFERENCE_MISMATCH",
      "Checkout references do not match the payment.",
    );
  }

  if (
    session.currency !== "usd" ||
    session.amount_total !== payment.amountUsdCents
  ) {
    throw new StripeFulfillmentError(
      "CHECKOUT_AMOUNT_MISMATCH",
      "Checkout amount does not match the payment.",
    );
  }

  const lineItems = session.line_items?.data ?? [];
  const lineItem = lineItems[0];
  const priceId =
    typeof lineItem?.price === "string"
      ? lineItem.price
      : lineItem?.price?.id;

  if (
    lineItems.length !== 1 ||
    lineItem?.quantity !== 1 ||
    priceId !== payment.stripePriceId
  ) {
    throw new StripeFulfillmentError(
      "CHECKOUT_LINE_ITEM_MISMATCH",
      "Checkout line items do not match the payment.",
    );
  }

  return {
    paymentIntentId: paymentIntentId(session),
  };
}
