import { describe, expect, it } from "vitest";

import {
  hasCompletePriceRuleSet,
  priceBookAdminActionSchema,
  requiredPriceRuleKeys,
} from "@/lib/pricing/admin-contracts";

function completeRules() {
  return requiredPriceRuleKeys.map((rule) => ({
    ...rule,
    providerOutputCredits: "45",
    includedInputCount: rule.operation === "text" ? 0 : 1,
    extraInputCredits: rule.operation === "fusion" ? "3" : "0",
    profitRateOverride: null,
    discountRateOverride: null,
  }));
}

describe("price-book admin contracts", () => {
  it("recognizes the complete required rule matrix", () => {
    expect(hasCompletePriceRuleSet(completeRules())).toBe(true);
    expect(hasCompletePriceRuleSet(completeRules().slice(1))).toBe(false);
  });

  it("accepts a complete draft update", () => {
    expect(
      priceBookAdminActionSchema.safeParse({
        action: "update",
        priceBookId: "ec777958-0546-43dd-83a7-b564bcf29c03",
        defaultProfitRate: "0.200000",
        defaultDiscountRate: "0.100000",
        rules: completeRules(),
      }).success,
    ).toBe(true);
  });

  it("requires the complete current form when activating a draft", () => {
    expect(
      priceBookAdminActionSchema.safeParse({
        action: "activate",
        priceBookId: "ec777958-0546-43dd-83a7-b564bcf29c03",
        defaultProfitRate: "0.000000",
        defaultDiscountRate: "0.150000",
        rules: completeRules(),
      }).success,
    ).toBe(true);
    expect(
      priceBookAdminActionSchema.safeParse({
        action: "activate",
        priceBookId: "ec777958-0546-43dd-83a7-b564bcf29c03",
      }).success,
    ).toBe(false);
  });

  it("rejects discounts above 100%", () => {
    expect(
      priceBookAdminActionSchema.safeParse({
        action: "update",
        priceBookId: "ec777958-0546-43dd-83a7-b564bcf29c03",
        defaultProfitRate: "0.200000",
        defaultDiscountRate: "1.100000",
        rules: completeRules(),
      }).success,
    ).toBe(false);
  });

  it("rejects an incomplete draft update", () => {
    expect(
      priceBookAdminActionSchema.safeParse({
        action: "update",
        priceBookId: "ec777958-0546-43dd-83a7-b564bcf29c03",
        defaultProfitRate: "0.200000",
        defaultDiscountRate: "0.100000",
        rules: completeRules().slice(0, -1),
      }).success,
    ).toBe(false);
  });
});
