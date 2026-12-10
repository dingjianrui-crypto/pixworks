import { z } from "zod";

export const productModels = [
  "pixworks_4",
  "pixworks_4_pro",
  "pixworks_4_5",
] as const;
export const pricingOperations = [
  "text",
  "single_reference",
  "fusion",
  "editor",
] as const;
export const resolutions = ["1k", "1.5k", "2k", "3k", "4k"] as const;

export type ProductModel = (typeof productModels)[number];
export type PricingOperation = (typeof pricingOperations)[number];
export type Resolution = (typeof resolutions)[number];

export const productModelConfig: Record<
  ProductModel,
  {
    label: string;
    resolutions: readonly [Resolution, ...Resolution[]];
    maxInputs: number;
  }
> = {
  pixworks_4: {
    label: "Pixworks AI 4.0",
    resolutions: ["2k", "3k", "4k"],
    maxInputs: 14,
  },
  pixworks_4_pro: {
    label: "Pixworks AI 4.0 Pro",
    resolutions: ["1k", "2k"],
    maxInputs: 10,
  },
  pixworks_4_5: {
    label: "Pixworks AI 4.5",
    resolutions: ["1k", "1.5k", "2k"],
    maxInputs: 10,
  },
};

export const pricingQuoteRequestSchema = z
  .object({
    productModel: z.enum(productModels),
    operation: z.enum(pricingOperations),
    resolution: z.enum(resolutions),
    inputCount: z.number().int().min(0).max(14),
  })
  .strict()
  .superRefine((value, context) => {
    const { resolutions: allowedResolutions, maxInputs } =
      productModelConfig[value.productModel];

    if (!allowedResolutions.includes(value.resolution)) {
      context.addIssue({
        code: "custom",
        path: ["resolution"],
        message: "The selected model does not support this resolution.",
      });
    }

    if (
      value.operation === "editor" &&
      value.productModel !== "pixworks_4_pro"
    ) {
      context.addIssue({
        code: "custom",
        path: ["operation"],
        message: "Editor pricing is only available for Pixworks AI 4.0 Pro.",
      });
    }

    if (value.operation === "text" && value.inputCount !== 0) {
      context.addIssue({
        code: "custom",
        path: ["inputCount"],
        message: "Text generation cannot include reference images.",
      });
    }

    if (
      (value.operation === "single_reference" ||
        value.operation === "editor") &&
      value.inputCount !== 1
    ) {
      context.addIssue({
        code: "custom",
        path: ["inputCount"],
        message: "This operation requires exactly one input image.",
      });
    }

    if (value.operation === "fusion" && value.inputCount > maxInputs) {
      context.addIssue({
        code: "custom",
        path: ["inputCount"],
        message: `This model supports at most ${maxInputs} input images.`,
      });
    }
  });

export type PricingQuoteRequest = z.infer<typeof pricingQuoteRequestSchema>;

export type PricingQuoteResponse = {
  priceBookVersion: string;
  providerBaselineCredits: string;
  profitRate: string;
  discountRate: string;
  finalChargeCredits: string;
  currency: "credits";
};
