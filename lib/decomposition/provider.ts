import "server-only";

import {
  decompositionImageLimits,
  type DecompositionBoundingBox,
  type DecompositionModel,
  type DecompositionRequest,
} from "@/lib/decomposition/contracts";
import { getServerEnv } from "@/lib/env";
import { GenerationProviderError } from "@/lib/generation/provider";

type ProviderLayer = {
  url: string;
  width: number;
  height: number;
  outputFormat: "png" | "jpeg";
  zIndex: number;
  boundingBox: DecompositionBoundingBox | null;
  name: string | null;
  description: string | null;
  recognizedText?: string;
};

function parseSize(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^(\d+)x(\d+)$/.exec(value);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseCoordinates(value: unknown) {
  if (
    !Array.isArray(value) ||
    value.length !== 4 ||
    !value.every((coordinate) => Number.isInteger(coordinate))
  ) {
    return null;
  }
  return value as [number, number, number, number];
}

function parseProviderLayers(
  value: unknown,
  maxImages: number,
): ProviderLayer[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxImages) {
    throw new GenerationProviderError(
      "INVALID_PROVIDER_OUTPUT",
      "The image provider returned an invalid layer manifest.",
    );
  }

  const seenZIndexes = new Set<number>();
  const layers = value.map((item): ProviderLayer => {
    if (!item || typeof item !== "object") {
      throw new GenerationProviderError(
        "INVALID_PROVIDER_OUTPUT",
        "The image provider returned an invalid layer.",
      );
    }
    const record = item as Record<string, unknown>;
    const size = parseSize(record.size);
    const zIndex = record.z_index;
    const outputFormat = record.output_format;
    if (
      typeof record.url !== "string" ||
      !size ||
      !Number.isInteger(zIndex) ||
      (outputFormat !== "png" && outputFormat !== "jpeg") ||
      seenZIndexes.has(zIndex as number)
    ) {
      throw new GenerationProviderError(
        "INVALID_PROVIDER_OUTPUT",
        "The image provider returned an invalid layer.",
      );
    }
    seenZIndexes.add(zIndex as number);

    if (zIndex === 0) {
      return {
        url: record.url,
        ...size,
        outputFormat,
        zIndex: 0,
        boundingBox: null,
        name: null,
        description: null,
      };
    }

    const rawBox = record.bounding_box;
    const absolute =
      rawBox && typeof rawBox === "object"
        ? parseCoordinates((rawBox as Record<string, unknown>).absolute)
        : null;
    const normalized =
      rawBox && typeof rawBox === "object"
        ? parseCoordinates((rawBox as Record<string, unknown>).normalized)
        : null;
    if (
      !absolute ||
      !normalized ||
      absolute[2] <= absolute[0] ||
      absolute[3] <= absolute[1] ||
      typeof record.name !== "string" ||
      typeof record.description !== "string"
    ) {
      throw new GenerationProviderError(
        "INVALID_PROVIDER_OUTPUT",
        "The image provider returned invalid layer coordinates.",
      );
    }

    const recognition = record.text_recognition as
      { text?: unknown } | undefined;
    const recognizedText =
      typeof recognition?.text === "string" && recognition.text.trim()
        ? recognition.text
        : undefined;

    return {
      url: record.url,
      ...size,
      outputFormat,
      zIndex: zIndex as number,
      boundingBox: { absolute, normalized },
      name: record.name,
      description: record.description,
      recognizedText,
    };
  });

  layers.sort((left, right) => left.zIndex - right.zIndex);
  if (layers[0]?.zIndex !== 0 || layers.length < 2) {
    throw new GenerationProviderError(
      "INVALID_PROVIDER_OUTPUT",
      "The image provider returned no usable decomposition.",
    );
  }
  return layers;
}

export function getDecompositionVendorModelId(model: DecompositionModel) {
  const env = getServerEnv();
  return model === "pixworks_4_5"
    ? env.VOLCENGINE_SEEDREAM_55_MODEL_ID
    : env.VOLCENGINE_DECOMPOSITION_MODEL_ID;
}

export async function callVolcengineDecomposition(
  input: DecompositionRequest,
  image: string,
): Promise<{ layers: ProviderLayer[]; providerRequestId: string | null }> {
  const env = getServerEnv();
  if (!env.VOLCENGINE_ARK_API_KEY) {
    throw new GenerationProviderError(
      "GENERATION_NOT_CONFIGURED",
      "Image decomposition is not configured.",
    );
  }

  const isSeedream55 = input.productModel === "pixworks_4_5";
  const maxImages = isSeedream55
    ? (input.maxImages ?? decompositionImageLimits.default)
    : 17;
  const model = getDecompositionVendorModelId(input.productModel);
  const payload: Record<string, unknown> = {
    model,
    image,
    size: "auto",
    output_format: "png",
    response_format: "url",
    watermark: false,
    layer_decomposition: true,
    optimize_prompt_options: { mode: "standard" },
  };
  if (isSeedream55) {
    payload.layer_decomposition_options = {
      max_images: maxImages,
      text_recognition: input.textRecognition ?? false,
    };
  }
  if (input.prompt) payload.prompt = input.prompt;

  let response: Response;
  try {
    response = await fetch(
      `${env.VOLCENGINE_ARK_BASE_URL.replace(/\/$/, "")}/images/generations`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.VOLCENGINE_ARK_API_KEY}`,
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
    response.headers.get("x-request-id") ?? response.headers.get("x-tt-logid");
  const body = (await response.json().catch(() => null)) as {
    data?: unknown;
    error?: { code?: string; message?: string };
  } | null;

  if (!response.ok || body?.error) {
    const code = body?.error?.code;
    const providerCode =
      typeof code === "string" && /^[\w.-]{1,128}$/.test(code) ? code : null;
    const details = {
      status: response.status,
      providerCode,
      providerRequestId,
      model,
      maxImages,
      textRecognition: input.textRecognition ?? false,
    };
    console.warn(
      `Volcengine rejected a decomposition request ${JSON.stringify(details)}`,
    );

    const normalizedCode = providerCode?.toLowerCase() ?? "";
    const rejected =
      response.status === 400 &&
      (normalizedCode.includes("moderation") ||
        normalizedCode.includes("sensitive") ||
        normalizedCode.includes("content"));
    throw new GenerationProviderError(
      rejected ? "CONTENT_REJECTED" : "PROVIDER_UNAVAILABLE",
      rejected
        ? "The request was rejected by the provider's content policy."
        : "The image provider could not complete this decomposition.",
    );
  }

  return {
    layers: parseProviderLayers(body?.data, maxImages),
    providerRequestId,
  };
}
