import { describe, expect, it } from "vitest";

import {
  calculateGenerationPrice,
  RATE_SCALE,
} from "@/lib/pricing/calculate";

describe("calculateGenerationPrice", () => {
  it("prices the Lite launch rule", () => {
    expect(
      calculateGenerationPrice({
        outputCredits: 35n,
        inputCount: 14,
        includedInputCount: 14,
        extraInputCredits: 0n,
        profitRatePpm: 0n,
        discountRatePpm: 0n,
      }),
    ).toEqual({ baselineCredits: 35n, finalCredits: 35n });
  });

  it("adds Pro credits after the first input", () => {
    expect(
      calculateGenerationPrice({
        outputCredits: 90n,
        inputCount: 3,
        includedInputCount: 1,
        extraInputCredits: 3n,
        profitRatePpm: 0n,
        discountRatePpm: 0n,
      }),
    ).toEqual({ baselineCredits: 96n, finalCredits: 96n });
  });

  it("applies profit then discount and rounds up", () => {
    expect(
      calculateGenerationPrice({
        outputCredits: 45n,
        inputCount: 1,
        includedInputCount: 1,
        extraInputCredits: 3n,
        profitRatePpm: 200_000n,
        discountRatePpm: 100_000n,
      }),
    ).toEqual({ baselineCredits: 45n, finalCredits: 49n });
  });

  it("supports a 100% discount", () => {
    expect(
      calculateGenerationPrice({
        outputCredits: 90n,
        inputCount: 1,
        includedInputCount: 1,
        extraInputCredits: 3n,
        profitRatePpm: 0n,
        discountRatePpm: RATE_SCALE,
      }).finalCredits,
    ).toBe(0n);
  });
});
