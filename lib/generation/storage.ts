import "server-only";

import { put } from "@vercel/blob";
import sharp, { type Metadata } from "sharp";

import { getServerEnv } from "@/lib/env";
import { GenerationProviderError } from "@/lib/generation/provider";

const MAX_PROVIDER_OUTPUT_BYTES = 50 * 1024 * 1024;
const MAX_OUTPUT_DOWNLOAD_TIMEOUT_MS = 120_000;
const MAX_OUTPUT_UPLOAD_TIMEOUT_MS = 120_000;
const MULTIPART_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;

function timeoutWithinDeadline(deadlineAt: number, maximumMs: number) {
  const remainingMs = deadlineAt - Date.now();
  if (remainingMs <= 0) {
    throw new GenerationProviderError(
      "OUTPUT_PERSISTENCE_FAILED",
      "The generated image could not be saved before the request deadline.",
    );
  }
  return Math.min(maximumMs, remainingMs);
}

function isTimeoutError(error: unknown) {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" ||
      ("code" in error && error.code === 23))
  );
}

export async function persistGeneratedImage(
  taskId: string,
  providerUrl: string,
  deadlineAt = Date.now() + MAX_OUTPUT_DOWNLOAD_TIMEOUT_MS,
) {
  const env = getServerEnv();
  if (!env.PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN) {
    throw new GenerationProviderError(
      "GENERATION_NOT_CONFIGURED",
      "Private image storage is not configured.",
    );
  }

  let source: Buffer;
  try {
    const response = await fetch(providerUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(
        timeoutWithinDeadline(
          deadlineAt,
          MAX_OUTPUT_DOWNLOAD_TIMEOUT_MS,
        ),
      ),
    });

    const contentLength = Number(response.headers.get("content-length") ?? 0);
    if (
      !response.ok ||
      (contentLength > 0 && contentLength > MAX_PROVIDER_OUTPUT_BYTES)
    ) {
      throw new GenerationProviderError(
        "INVALID_PROVIDER_OUTPUT",
        "The generated image could not be downloaded.",
      );
    }

    source = Buffer.from(await response.arrayBuffer());
    if (source.length === 0 || source.length > MAX_PROVIDER_OUTPUT_BYTES) {
      throw new GenerationProviderError(
        "INVALID_PROVIDER_OUTPUT",
        "The generated image is invalid.",
      );
    }
  } catch (error) {
    if (error instanceof GenerationProviderError) throw error;
    throw new GenerationProviderError(
      "OUTPUT_DOWNLOAD_FAILED",
      isTimeoutError(error)
        ? "Downloading the generated image timed out. Please retry."
        : "The generated image could not be downloaded.",
    );
  }

  let normalized: Buffer;
  let metadata: Metadata;
  try {
    const pipeline = sharp(source, {
      failOn: "error",
      limitInputPixels: env.MAX_IMAGE_PIXELS,
    }).rotate();
    metadata = await pipeline.metadata();
    normalized = await pipeline.png().toBuffer();
  } catch {
    throw new GenerationProviderError(
      "INVALID_PROVIDER_OUTPUT",
      "The generated image is invalid.",
    );
  }

  if (!metadata.width || !metadata.height) {
    throw new GenerationProviderError(
      "INVALID_PROVIDER_OUTPUT",
      "The generated image has no dimensions.",
    );
  }

  let blob;
  try {
    blob = await put(`outputs/${taskId}.png`, normalized, {
      access: "private",
      abortSignal: AbortSignal.timeout(
        timeoutWithinDeadline(deadlineAt, MAX_OUTPUT_UPLOAD_TIMEOUT_MS),
      ),
      addRandomSuffix: false,
      contentType: "image/png",
      maximumSizeInBytes: MAX_PROVIDER_OUTPUT_BYTES,
      multipart: normalized.length > MULTIPART_UPLOAD_THRESHOLD_BYTES,
      token: env.PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN,
    });
  } catch (error) {
    if (error instanceof GenerationProviderError) throw error;
    throw new GenerationProviderError(
      "OUTPUT_STORAGE_FAILED",
      isTimeoutError(error)
        ? "Saving the generated image timed out. Please retry."
        : "The generated image could not be saved.",
    );
  }

  return {
    url: blob.url,
    width: metadata.width,
    height: metadata.height,
  };
}
