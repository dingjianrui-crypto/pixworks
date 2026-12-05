import { z } from "zod";

import { creditPacks } from "@/lib/pricing/credit-packs";
import type { ServerEnv } from "@/lib/env";

export const creditPackCodes = ["starter", "pro"] as const;
export type CreditPackCode = (typeof creditPackCodes)[number];

export const checkoutSessionRequestSchema = z
  .object({
    packCode: z.enum(creditPackCodes),
  })
  .strict();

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
    ...creditPacks[packCode],
    stripePriceId,
  };
}
