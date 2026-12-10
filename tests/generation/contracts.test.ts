import { describe, expect, it } from "vitest";

import {
  generationRequestSchema,
  operationForInputCount,
} from "@/lib/generation/contracts";

const baseRequest = {
  prompt: "A clean studio product photograph",
  aspectRatio: "16:9",
  idempotencyKey: "6d6e896d-7a0a-4cce-bbfc-e197379172c4",
};

describe("generationRequestSchema", () => {
  it.each([
    ["pixworks_4", "4k"],
    ["pixworks_4_pro", "1k"],
    ["pixworks_4_5", "1.5k"],
  ] as const)(
    "accepts text-only generation for %s",
    (productModel, resolution) => {
      expect(
        generationRequestSchema.safeParse({
          ...baseRequest,
          productModel,
          resolution,
          imageUrls: [],
        }).success,
      ).toBe(true);
    },
  );

  it.each([
    ["pixworks_4", "3k", 14],
    ["pixworks_4_pro", "2k", 10],
    ["pixworks_4_5", "1.5k", 10],
  ] as const)(
    "accepts the maximum multi-image input for %s",
    (productModel, resolution, inputCount) => {
      expect(
        generationRequestSchema.safeParse({
          ...baseRequest,
          productModel,
          resolution,
          imageUrls: Array.from(
            { length: inputCount },
            (_, index) => `https://blob.example/input-${index}.png`,
          ),
        }).success,
      ).toBe(true);
    },
  );

  it.each(["pixworks_4_pro", "pixworks_4_5"] as const)(
    "rejects more than ten references for %s",
    (productModel) => {
      expect(
        generationRequestSchema.safeParse({
          ...baseRequest,
          productModel,
          resolution: "2k",
          imageUrls: Array.from(
            { length: 11 },
            (_, index) => `https://blob.example/input-${index}.png`,
          ),
        }).success,
      ).toBe(false);
    },
  );

  it.each(["pixworks_4_pro", "pixworks_4_5"] as const)(
    "rejects unsupported 4K preset for %s",
    (productModel) => {
      expect(
        generationRequestSchema.safeParse({
          ...baseRequest,
          productModel,
          resolution: "4k",
          imageUrls: [],
        }).success,
      ).toBe(false);
    },
  );

  it("accepts one composited image for editor generation", () => {
    expect(
      generationRequestSchema.safeParse({
        ...baseRequest,
        productModel: "pixworks_4_pro",
        operation: "editor",
        resolution: "1k",
        imageUrls: ["https://blob.example/editor-composite.webp"],
      }).success,
    ).toBe(true);
  });

  it.each([
    ["pixworks_4", ["https://blob.example/editor-composite.webp"]],
    ["pixworks_4_5", ["https://blob.example/editor-composite.webp"]],
    ["pixworks_4_pro", []],
  ] as const)(
    "rejects an invalid editor model or input count",
    (productModel, imageUrls) => {
      expect(
        generationRequestSchema.safeParse({
          ...baseRequest,
          productModel,
          operation: "editor",
          resolution: "2k",
          imageUrls,
        }).success,
      ).toBe(false);
    },
  );
});

describe("operationForInputCount", () => {
  it("maps zero, one, and multiple references to their pricing operations", () => {
    expect(operationForInputCount(0)).toBe("text");
    expect(operationForInputCount(1)).toBe("single_reference");
    expect(operationForInputCount(2)).toBe("fusion");
  });
});
