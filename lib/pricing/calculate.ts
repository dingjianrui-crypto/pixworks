export const RATE_SCALE = 1_000_000n;

export type PricingInput = {
  outputCredits: bigint;
  inputCount: number;
  includedInputCount: number;
  extraInputCredits: bigint;
  profitRatePpm: bigint;
  discountRatePpm: bigint;
};

export type PricingResult = {
  baselineCredits: bigint;
  finalCredits: bigint;
};

export function calculateGenerationPrice(input: PricingInput): PricingResult {
  if (input.outputCredits < 0n || input.extraInputCredits < 0n) {
    throw new RangeError("Credit values must be non-negative");
  }
  if (input.inputCount < 0 || input.includedInputCount < 0) {
    throw new RangeError("Input counts must be non-negative");
  }
  if (input.profitRatePpm < 0n) {
    throw new RangeError("Profit rate must be non-negative");
  }
  if (
    input.discountRatePpm < 0n ||
    input.discountRatePpm > RATE_SCALE
  ) {
    throw new RangeError("Discount rate must be between 0% and 100%");
  }

  const extraInputs = BigInt(
    Math.max(0, input.inputCount - input.includedInputCount),
  );
  const baselineCredits =
    input.outputCredits + extraInputs * input.extraInputCredits;

  const numerator =
    baselineCredits *
    (RATE_SCALE + input.profitRatePpm) *
    (RATE_SCALE - input.discountRatePpm);
  const denominator = RATE_SCALE * RATE_SCALE;
  const finalCredits =
    numerator === 0n ? 0n : (numerator + denominator - 1n) / denominator;

  return { baselineCredits, finalCredits };
}
