import { z } from "zod";

import {
  productModels,
  resolutions,
  type PricingOperation,
} from "@/lib/pricing/contracts";

export const aspectRatios = [
  "default",
  "1:1",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "9:16",
  "16:9",
  "21:9",
] as const;

export type AspectRatio = (typeof aspectRatios)[number];

export const generationRequestSchema = z
  .object({
    productModel: z.enum(productModels),
    prompt: z.string().trim().min(1).max(1000),
    aspectRatio: z.enum(aspectRatios),
    resolution: z.enum(resolutions),
    imageUrls: z.array(z.url()).max(14),
    operation: z.literal("editor").optional(),
    idempotencyKey: z.uuid(),
  })
  .strict()
  .superRefine((value, context) => {
    const allowedResolutions: readonly string[] =
      value.productModel === "pixworks_4" ? ["2k", "3k", "4k"] : ["1k", "2k"];

    if (!allowedResolutions.includes(value.resolution)) {
      context.addIssue({
        code: "custom",
        path: ["resolution"],
        message: "The selected model does not support this resolution.",
      });
    }

    const maxInputs = value.productModel === "pixworks_4" ? 14 : 10;
    if (value.imageUrls.length > maxInputs) {
      context.addIssue({
        code: "custom",
        path: ["imageUrls"],
        message: `This model supports at most ${maxInputs} reference images.`,
      });
    }

    if (
      value.operation === "editor" &&
      (value.productModel !== "pixworks_4_pro" || value.imageUrls.length !== 1)
    ) {
      context.addIssue({
        code: "custom",
        path: ["operation"],
        message:
          "Editor generation requires Pixworks AI 4.0 Pro and exactly one input image.",
      });
    }
  });

export type GenerationRequest = z.infer<typeof generationRequestSchema>;

export type GenerationTaskResponse = {
  id: string;
  status: "processing" | "succeeded" | "failed";
  taskKind: "generation" | "editor" | "decomposition";
  productModel: "pixworks_4" | "pixworks_4_pro";
  prompt: string;
  aspectRatio: AspectRatio;
  resolution: "1k" | "2k" | "3k" | "4k";
  inputCount: number;
  referenceImageUrls: string[];
  finalChargeCredits: string;
  imageUrl: string | null;
  width: number | null;
  height: number | null;
  failureCode: string | null;
  createdAt: string;
};

export function operationForInputCount(inputCount: number): PricingOperation {
  if (inputCount === 0) return "text";
  if (inputCount === 1) return "single_reference";
  return "fusion";
}
