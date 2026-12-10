import { describe, expect, it } from "vitest";

import { pricingQuoteRequestSchema } from "@/lib/pricing/contracts";

describe("pricingQuoteRequestSchema", () => {
  it("accepts Lite fusion draft quotes while images are still being selected", () => {
    expect(
      pricingQuoteRequestSchema.safeParse({
        productModel: "pixworks_4",
        operation: "fusion",
        resolution: "4k",
        inputCount: 0,
      }).success,
    ).toBe(true);
  });

  it.each([
    ["pixworks_4_pro", "2k"],
    ["pixworks_4_5", "1.5k"],
  ] as const)(
    "accepts multi-reference pricing for %s",
    (productModel, resolution) => {
      expect(
        pricingQuoteRequestSchema.safeParse({
          productModel,
          operation: "fusion",
          resolution,
          inputCount: 10,
        }).success,
      ).toBe(true);
    },
  );

  it("rejects unsupported model and resolution combinations", () => {
    expect(
      pricingQuoteRequestSchema.safeParse({
        productModel: "pixworks_4_pro",
        operation: "text",
        resolution: "4k",
        inputCount: 0,
      }).success,
    ).toBe(false);
  });

  it("rejects an input image on a text-only quote", () => {
    expect(
      pricingQuoteRequestSchema.safeParse({
        productModel: "pixworks_4",
        operation: "text",
        resolution: "2k",
        inputCount: 1,
      }).success,
    ).toBe(false);
  });
});
