import { z } from "zod";

import type { ServerEnv } from "@/lib/env";

export const creditPackCodes = ["starter", "pro"] as const;
export type CreditPackCode = (typeof creditPackCodes)[number];

export const checkoutSessionRequestSchema = z
  .object({
    packCode: z.enum(creditPackCodes),
  })
  .strict();

const packSnapshots = {
  starter: {
    amountUsdCents: 1_000,
    credits: 10_000n,
  },
  pro: {
    amountUsdCents: 5_000,
    credits: 50_500n,
  },
} as const;

export function getCreditPack(
  packCode: CreditPackCode,
  env: Pick<
    ServerEnv,
    "STRIPE_STARTER_PRICE_ID" | "STRIPE_PRO_PRICE_ID"
  >,
) {
  const stripePriceId =
    packCode === "starter"
      ? env.STRIPE_STARTER_PRICE_ID
      : env.STRIPE_PRO_PRICE_ID;

  if (!stripePriceId) return null;

  return {
    code: packCode,
    ...packSnapshots[packCode],
    stripePriceId,
  };
}
