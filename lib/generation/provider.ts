import "server-only";

import type {
  AspectRatio,
  GenerationRequest,
} from "@/lib/generation/contracts";
import type { ServerEnv } from "@/lib/env";

type ModelKey = GenerationRequest["productModel"];
type Resolution = GenerationRequest["resolution"];

const seedream1kSizes = {
  "1:1": "1024x1024",
  "4:3": "1152x864",
  "3:4": "864x1152",
  "3:2": "1248x832",
  "2:3": "832x1248",
  "9:16": "800x1424",
  "16:9": "1424x800",
  "21:9": "1568x672",
};

const seedream2kSizes = {
  "1:1": "2048x2048",
  "4:3": "2368x1776",
  "3:4": "1776x2368",
  "3:2": "2496x1664",
  "2:3": "1664x2496",
  "9:16": "1584x2816",
  "16:9": "2816x1584",
  "21:9": "3136x1344",
};

const providerSizes: Record<
  ModelKey,
  Partial<Record<Resolution, Record<Exclude<AspectRatio, "default">, string>>>
> = {
  pixworks_4: {
    "2k": {
      "1:1": "2048x2048",
      "4:3": "2304x1728",
      "3:4": "1728x2304",
      "3:2": "2496x1664",
      "2:3": "1664x2496",
      "9:16": "1600x2848",
      "16:9": "2848x1600",
      "21:9": "3136x1344",
    },
    "3k": {
      "1:1": "3072x3072",
      "4:3": "3456x2592",
      "3:4": "2592x3456",
      "3:2": "3744x2496",
      "2:3": "2496x3744",
      "9:16": "2304x4096",
      "16:9": "4096x2304",
      "21:9": "4704x2016",
    },
    "4k": {
      "1:1": "4096x4096",
      "4:3": "4704x3520",
      "3:4": "3520x4704",
      "3:2": "4992x3328",
      "2:3": "3328x4992",
      "9:16": "3040x5504",
      "16:9": "5504x3040",
      "21:9": "6240x2656",
    },
  },
  pixworks_4_pro: {
    "1k": seedream1kSizes,
    "2k": seedream2kSizes,
  },
  pixworks_4_5: {
    "1k": seedream1kSizes,
    "1.5k": {
      "1:1": "1536x1536",
      "4:3": "1792x1344",
      "3:4": "1344x1792",
      "3:2": "1872x1248",
      "2:3": "1248x1872",
      "9:16": "1152x2048",
      "16:9": "2048x1152",
      "21:9": "2352x1008",
    },
    "2k": seedream2kSizes,
  },
};

export class GenerationProviderError extends Error {
  constructor(
    public readonly code:
      | "GENERATION_NOT_CONFIGURED"
      | "CONTENT_REJECTED"
      | "PROVIDER_UNAVAILABLE"
      | "OUTPUT_DOWNLOAD_FAILED"
      | "OUTPUT_STORAGE_FAILED"
      | "OUTPUT_PERSISTENCE_FAILED"
      | "INVALID_PROVIDER_OUTPUT",
    message: string,
  ) {
    super(message);
    this.name = "GenerationProviderError";
  }
}

export function resolveProviderSize(
  productModel: ModelKey,
  resolution: Resolution,
  aspectRatio: AspectRatio,
) {
  if (aspectRatio === "default") return resolution.toUpperCase();

  const size = providerSizes[productModel][resolution]?.[aspectRatio];
  if (!size) {
    throw new GenerationProviderError(
      "INVALID_PROVIDER_OUTPUT",
      "The selected output dimensions are not supported.",
    );
  }
  return size;
}

type GenerationProviderConfig = {
  modelId: string;
  baseUrl: string;
  apiKey: string;
};

export function getGenerationProviderConfig(
  productModel: ModelKey,
  env: ServerEnv,
): GenerationProviderConfig | null {
  const useVolcengine = productModel === "pixworks_4_5";
  const baseUrl = useVolcengine
    ? env.VOLCENGINE_ARK_BASE_URL
    : env.BYTEPLUS_ARK_BASE_URL;
  const apiKey = useVolcengine
    ? env.VOLCENGINE_ARK_API_KEY
    : env.BYTEPLUS_ARK_API_KEY;
  const modelId = {
    pixworks_4: env.BYTEPLUS_LITE_MODEL_ID,
    pixworks_4_pro: env.BYTEPLUS_PRO_MODEL_ID,
    pixworks_4_5: env.VOLCENGINE_SEEDREAM_55_MODEL_ID,
  }[productModel];
  return apiKey && modelId ? { baseUrl, apiKey, modelId } : null;
}

export async function generateImage(
  input: GenerationRequest,
  { modelId, apiKey, baseUrl }: GenerationProviderConfig,
): Promise<{ url: string; providerRequestId: string | null }> {
  const payload: Record<string, unknown> = {
    model: modelId,
    prompt: input.prompt,
    size: resolveProviderSize(
      input.productModel,
      input.resolution,
      input.aspectRatio,
    ),
    output_format: "png",
    response_format: "url",
    watermark: false,
  };

  if (input.imageUrls.length === 1) {
    payload.image = input.imageUrls[0];
  } else if (input.imageUrls.length > 1) {
    payload.image = input.imageUrls;
  }

  if (input.productModel === "pixworks_4") {
    payload.sequential_image_generation = "disabled";
  }

  let response: Response;
  try {
    response = await fetch(
      `${baseUrl.replace(/\/$/, "")}/images/generations`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(180_000),
      },
    );
  } catch {
    throw new GenerationProviderError(
      "PROVIDER_UNAVAILABLE",
      "The image provider could not be reached.",
    );
  }

  const providerRequestId =
    response.headers.get("x-request-id") ??
    response.headers.get("x-tt-logid");
  const body = (await response.json().catch(() => null)) as {
    data?: Array<{ url?: unknown; error?: { code?: string } }>;
    error?: { code?: string; message?: string };
  } | null;

  if (!response.ok || body?.error) {
    const providerCode = body?.error?.code?.toLowerCase() ?? "";
    const rejected =
      response.status === 400 &&
      (providerCode.includes("moderation") ||
        providerCode.includes("sensitive") ||
        providerCode.includes("content"));
    throw new GenerationProviderError(
      rejected ? "CONTENT_REJECTED" : "PROVIDER_UNAVAILABLE",
      rejected
        ? "The request was rejected by the provider's content policy."
        : "The image provider could not complete this request.",
    );
  }

  const outputUrl = body?.data?.find(
    (item) => typeof item.url === "string",
  )?.url;
  if (typeof outputUrl !== "string") {
    throw new GenerationProviderError(
      "INVALID_PROVIDER_OUTPUT",
      "The image provider returned no usable image.",
    );
  }

  return { url: outputUrl, providerRequestId };
}
