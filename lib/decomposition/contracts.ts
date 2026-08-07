import { z } from "zod";

export const decompositionRequestSchema = z
  .object({
    imageUrl: z.url(),
    prompt: z.string().trim().max(1000).default(""),
    idempotencyKey: z.uuid(),
  })
  .strict();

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
