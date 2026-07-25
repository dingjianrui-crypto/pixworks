import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { priceBooks, priceRules } from "@/lib/db/schema";
import {
  calculateGenerationPrice,
  RATE_SCALE,
} from "@/lib/pricing/calculate";
import type {
  PricingQuoteRequest,
  PricingQuoteResponse,
} from "@/lib/pricing/contracts";

export class PricingConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingConfigurationError";
  }
}

export function rateToPartsPerMillion(rate: string) {
  if (!/^\d+(?:\.\d{1,6})?$/.test(rate)) {
    throw new PricingConfigurationError(`Invalid fixed-point rate: ${rate}`);
  }

  const [whole, fraction = ""] = rate.split(".");
  return BigInt(whole) * RATE_SCALE + BigInt(fraction.padEnd(6, "0"));
}

export function formatRate(partsPerMillion: bigint) {
  const whole = partsPerMillion / RATE_SCALE;
  const fraction = (partsPerMillion % RATE_SCALE)
    .toString()
    .padStart(6, "0");
  return `${whole}.${fraction}`;
}

export async function getPricingQuote(
  input: PricingQuoteRequest,
): Promise<PricingQuoteResponse> {
  const rows = await db
    .select({
      version: priceBooks.version,
      defaultProfitRate: priceBooks.defaultProfitRate,
      defaultDiscountRate: priceBooks.defaultDiscountRate,
      providerOutputCredits: priceRules.providerOutputCredits,
      includedInputCount: priceRules.includedInputCount,
      extraInputCredits: priceRules.extraInputCredits,
      profitRateOverride: priceRules.profitRateOverride,
      discountRateOverride: priceRules.discountRateOverride,
    })
    .from(priceBooks)
    .innerJoin(priceRules, eq(priceRules.priceBookId, priceBooks.id))
    .where(
      and(
        eq(priceBooks.status, "active"),
        eq(priceRules.productModel, input.productModel),
        eq(priceRules.operation, input.operation),
        eq(priceRules.resolution, input.resolution),
      ),
    )
    .limit(2);

  if (rows.length !== 1) {
    throw new PricingConfigurationError(
      rows.length === 0
        ? "No active price rule matches this request."
        : "More than one active price rule matches this request.",
    );
  }

  const rule = rows[0];
  const profitRate = rateToPartsPerMillion(
    rule.profitRateOverride ?? rule.defaultProfitRate,
  );
  const discountRate = rateToPartsPerMillion(
    rule.discountRateOverride ?? rule.defaultDiscountRate,
  );
  const result = calculateGenerationPrice({
    outputCredits: rule.providerOutputCredits,
    inputCount: input.inputCount,
    includedInputCount: rule.includedInputCount,
    extraInputCredits: rule.extraInputCredits,
    profitRatePpm: profitRate,
    discountRatePpm: discountRate,
  });

  return {
    priceBookVersion: rule.version,
    providerBaselineCredits: result.baselineCredits.toString(),
    profitRate: formatRate(profitRate),
    discountRate: formatRate(discountRate),
    finalChargeCredits: result.finalCredits.toString(),
    currency: "credits",
  };
}
