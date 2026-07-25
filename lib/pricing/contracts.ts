import { z } from "zod";

export const productModels = ["pixworks_4", "pixworks_4_pro"] as const;
export const pricingOperations = [
  "text",
  "single_reference",
  "fusion",
  "editor",
] as const;
export const resolutions = ["1k", "2k", "3k", "4k"] as const;

export type ProductModel = (typeof productModels)[number];
export type PricingOperation = (typeof pricingOperations)[number];
export type Resolution = (typeof resolutions)[number];

export const pricingQuoteRequestSchema = z
  .object({
    productModel: z.enum(productModels),
    operation: z.enum(pricingOperations),
    resolution: z.enum(resolutions),
    inputCount: z.number().int().min(0).max(14),
  })
  .strict()
  .superRefine((value, context) => {
    const allowedResolutions: readonly string[] =
      value.productModel === "pixworks_4"
        ? ["2k", "3k", "4k"]
        : ["1k", "2k"];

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

    const maxInputs = value.productModel === "pixworks_4" ? 14 : 10;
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
