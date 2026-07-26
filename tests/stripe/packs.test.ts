import { describe, expect, it } from "vitest";

import {
  checkoutSessionRequestSchema,
  getCreditPack,
} from "@/lib/stripe/packs";

describe("Stripe credit packs", () => {
  it("accepts only known pack codes", () => {
    expect(
      checkoutSessionRequestSchema.safeParse({ packCode: "starter" }).success,
    ).toBe(true);
    expect(
      checkoutSessionRequestSchema.safeParse({ packCode: "enterprise" })
        .success,
    ).toBe(false);
  });

  it("uses the server-side amount, credit, and price snapshots", () => {
    expect(
      getCreditPack("starter", {
        STRIPE_STARTER_PRICE_ID: "price_starter",
        STRIPE_PRO_PRICE_ID: "price_pro",
      }),
    ).toEqual({
      code: "starter",
      amountUsdCents: 1_000,
      credits: 10_000n,
      stripePriceId: "price_starter",
    });
    expect(
      getCreditPack("pro", {
        STRIPE_STARTER_PRICE_ID: "price_starter",
        STRIPE_PRO_PRICE_ID: "price_pro",
      }),
    ).toEqual({
      code: "pro",
      amountUsdCents: 5_000,
      credits: 50_500n,
      stripePriceId: "price_pro",
    });
  });
});
