import { z } from "zod";

export const decompositionModels = ["pixworks_4_pro", "pixworks_4_5"] as const;
export type DecompositionModel = (typeof decompositionModels)[number];
export const defaultDecompositionModel = "pixworks_4_pro";
export const decompositionImageLimits = { min: 2, max: 100, default: 30 };

export const decompositionPricingQuote = {
  productModel: "pixworks_4_pro",
  operation: "editor",
  resolution: "1k",
  inputCount: 1,
} as const;

export const decompositionRequestSchema = z
  .object({
    imageUrl: z.url(),
    prompt: z.string().trim().max(1000).default(""),
    idempotencyKey: z.uuid(),
    productModel: z
      .enum(decompositionModels)
      .default(defaultDecompositionModel),
    maxImages: z
      .number()
      .int()
      .min(decompositionImageLimits.min)
      .max(decompositionImageLimits.max)
      .optional(),
    textRecognition: z.boolean().optional(),
  })
  .strict()
  .refine(
    ({ productModel, maxImages, textRecognition }) =>
      productModel === "pixworks_4_5" ||
      (maxImages === undefined && textRecognition === undefined),
    { message: "Max images and text recognition require Seedream 5.5." },
  );

export type DecompositionRequest = z.infer<typeof decompositionRequestSchema>;

export type DecompositionBoundingBox = {
  absolute: [number, number, number, number];
  normalized: [number, number, number, number];
};

export type DecompositionStoredLayer = {
  zIndex: number;
  blobUrl: string;
  width: number;
  height: number;
  outputFormat: "png" | "jpeg";
  boundingBox: DecompositionBoundingBox | null;
  name: string | null;
  description: string | null;
  recognizedText?: string;
};

export type DecompositionStoredManifest = {
  version: 1;
  layers: DecompositionStoredLayer[];
};

export type DecompositionLayerResponse = Omit<
  DecompositionStoredLayer,
  "blobUrl"
> & {
  imageUrl: string;
};

export type DecompositionTaskResponse = {
  id: string;
  status: "processing" | "succeeded" | "failed";
  prompt: string;
  sourceImageUrl: string;
  finalChargeCredits: string;
  layers: DecompositionLayerResponse[];
  width: number | null;
  height: number | null;
  failureCode: string | null;
  createdAt: string;
};
