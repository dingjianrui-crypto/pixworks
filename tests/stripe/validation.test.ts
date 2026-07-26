import type Stripe from "stripe";
import { describe, expect, it } from "vitest";

import type { Payment } from "@/lib/db/schema";
import {
  assertCheckoutSessionMatchesPayment,
  StripeFulfillmentError,
} from "@/lib/stripe/validation";

const payment: Payment = {
  id: "019fa456-d288-74f2-8aa3-98a40d03b4e2",
  userId: "628b98f9-a63f-4f20-ae41-f80f84ba9b86",
  packCode: "starter",
  amountUsdCents: 1_000,
  credits: 10_000n,
  stripePriceId: "price_starter",
  stripeCheckoutSessionId: "cs_test_starter",
  stripePaymentIntentId: null,
  status: "created",
  createdAt: new Date("2026-07-25T00:00:00Z"),
  paidAt: null,
};

function checkoutSession(
  overrides: Partial<Stripe.Checkout.Session> = {},
) {
  return {
    id: "cs_test_starter",
    client_reference_id: payment.id,
    currency: "usd",
    amount_total: 1_000,
    payment_intent: "pi_test_starter",
    metadata: {
      paymentId: payment.id,
      userId: payment.userId,
      packCode: payment.packCode,
    },
    line_items: {
      data: [
        {
          price: { id: "price_starter" },
          quantity: 1,
        },
      ],
    },
    ...overrides,
  } as unknown as Stripe.Checkout.Session;
}

describe("Stripe checkout verification", () => {
  it("accepts a paid session that exactly matches its payment snapshot", () => {
    expect(
      assertCheckoutSessionMatchesPayment(checkoutSession(), payment),
    ).toEqual({
      paymentIntentId: "pi_test_starter",
    });
  });

  it("fails closed when Stripe reports a different amount", () => {
    expect(() =>
      assertCheckoutSessionMatchesPayment(
        checkoutSession({ amount_total: 999 }),
        payment,
      ),
    ).toThrowError(
      expect.objectContaining<Partial<StripeFulfillmentError>>({
        code: "CHECKOUT_AMOUNT_MISMATCH",
      }),
    );
  });

  it("fails closed when the configured Stripe Price differs", () => {
    expect(() =>
      assertCheckoutSessionMatchesPayment(
        checkoutSession({
          line_items: {
            data: [
              {
                price: { id: "price_other" },
                quantity: 1,
              },
            ],
          } as Stripe.ApiList<Stripe.LineItem>,
        }),
        payment,
      ),
    ).toThrowError(
      expect.objectContaining<Partial<StripeFulfillmentError>>({
        code: "CHECKOUT_LINE_ITEM_MISMATCH",
      }),
    );
  });
});
