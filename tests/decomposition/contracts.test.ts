import { describe, expect, it } from "vitest";

import { decompositionRequestSchema } from "@/lib/decomposition/contracts";

const baseRequest = {
  imageUrl: "https://blob.example/inputs/user/source.png",
  idempotencyKey: "6d6e896d-7a0a-4cce-bbfc-e197379172c4",
};

describe("decompositionRequestSchema", () => {
  it("defaults to Seedream 5.5 for automatic decomposition", () => {
    expect(decompositionRequestSchema.safeParse(baseRequest)).toMatchObject({
      success: true,
      data: { prompt: "", productModel: "pixworks_4_5" },
    });
  });

  it("accepts a guided decomposition prompt", () => {
    expect(
      decompositionRequestSchema.safeParse({
        ...baseRequest,
        prompt: "Separate the subject, headline, and background.",
      }).success,
    ).toBe(true);
  });

  it("rejects unknown fields and prompts longer than 1000 characters", () => {
    expect(
      decompositionRequestSchema.safeParse({
        ...baseRequest,
        prompt: "x".repeat(1001),
        size: "2K",
      }).success,
    ).toBe(false);
  });
});
