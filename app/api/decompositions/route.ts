import { del, head } from "@vercel/blob";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import sharp from "sharp";

import { auth } from "@/lib/auth/config";
import { ensureUserProvisioned } from "@/lib/credits/provision-user";
import {
  decompositionPricingQuote,
  decompositionRequestSchema,
  type DecompositionStoredLayer,
  type DecompositionStoredManifest,
  type DecompositionTaskResponse,
} from "@/lib/decomposition/contracts";
import {
  callVolcengineDecomposition,
  getDecompositionVendorModelId,
} from "@/lib/decomposition/provider";
import { db } from "@/lib/db";
import {
  creditAccounts,
  creditLedger,
  tasks,
  type Task,
} from "@/lib/db/schema";
import { getServerEnv } from "@/lib/env";
import { GenerationProviderError } from "@/lib/generation/provider";
import { persistDecompositionImages } from "@/lib/generation/storage";
import { getPricingQuote } from "@/lib/pricing/quote";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const EXECUTION_BUDGET_MS = 280_000;
const MIN_IMAGE_PIXELS = 512 * 512;

class DecompositionSubmissionError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DecompositionSubmissionError";
  }
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
) {
  return NextResponse.json(
    { error: { code, message, ...details } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function serializeDecomposition(task: Task): DecompositionTaskResponse {
  return {
    id: task.id,
    status: task.status,
    prompt: task.prompt,
    sourceImageUrl: task.inputBlobUrls[0] ?? "",
    finalChargeCredits: task.finalChargeCredits.toString(),
    width: task.outputWidth,
    height: task.outputHeight,
    failureCode: task.failureCode,
    createdAt: task.createdAt.toISOString(),
    layers:
      task.status === "succeeded"
        ? (task.decompositionManifest?.layers ?? []).map((layer) => ({
            zIndex: layer.zIndex,
            width: layer.width,
            height: layer.height,
            outputFormat: layer.outputFormat,
            boundingBox: layer.boundingBox,
            name: layer.name,
            description: layer.description,
            recognizedText: layer.recognizedText,
            imageUrl: `/api/decompositions/${task.id}/images/${layer.zIndex}`,
          }))
        : [],
  };
}

async function requireApiUser() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new DecompositionSubmissionError(
      401,
      "UNAUTHORIZED",
      "Sign in to decompose images.",
    );
  }
  await ensureUserProvisioned(userId);
  return userId;
}

async function validateInputImage(userId: string, imageUrl: string) {
  const env = getServerEnv();
  const token = env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new DecompositionSubmissionError(
      503,
      "UPLOADS_NOT_CONFIGURED",
      "Image uploads are not configured.",
    );
  }

  let url: URL;
  try {
    url = new URL(imageUrl);
  } catch {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_IMAGE",
      "The input image URL is invalid.",
    );
  }
  const expectedPrefix = `/inputs/${userId}/`;
  if (
    url.protocol !== "https:" ||
    !decodeURIComponent(url.pathname).startsWith(expectedPrefix)
  ) {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_IMAGE",
      "The input image does not belong to this account.",
    );
  }

  let metadata;
  try {
    metadata = await head(imageUrl, { token });
  } catch {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_IMAGE",
      "The input image is unavailable.",
    );
  }
  if (
    !["image/jpeg", "image/png"].includes(metadata.contentType) ||
    metadata.size > env.MAX_DECOMPOSITION_UPLOAD_BYTES
  ) {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_IMAGE",
      "Use a JPG or PNG image no larger than 30 MB.",
    );
  }

  let source: Buffer;
  let imageMetadata;
  try {
    const response = await fetch(imageUrl, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error("download failed");
    source = Buffer.from(await response.arrayBuffer());
    if (
      source.length === 0 ||
      source.length > env.MAX_DECOMPOSITION_UPLOAD_BYTES
    ) {
      throw new Error("invalid size");
    }
    imageMetadata = await sharp(source, {
      failOn: "error",
      limitInputPixels: env.MAX_IMAGE_PIXELS,
    }).metadata();
  } catch {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_IMAGE",
      "The input image could not be validated.",
    );
  }

  const width = imageMetadata.width;
  const height = imageMetadata.height;
  const format = imageMetadata.format;
  if (format !== "png" && format !== "jpeg") {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_IMAGE",
      "Use a JPG or PNG image.",
    );
  }
  if (!width || !height) {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_IMAGE",
      "The input image has no usable dimensions.",
    );
  }
  const pixels = width * height;
  const aspectRatio = width / height;
  if (
    pixels < MIN_IMAGE_PIXELS ||
    pixels > env.MAX_IMAGE_PIXELS ||
    aspectRatio < 1 / 16 ||
    aspectRatio > 16
  ) {
    throw new DecompositionSubmissionError(
      400,
      "INVALID_INPUT_DIMENSIONS",
      "The image must contain 262,144–36,000,000 pixels with an aspect ratio between 1:16 and 16:1.",
    );
  }

  return `data:image/${format};base64,${source.toString("base64")}`;
}

async function refundFailedTask(task: Task, failureCode: string) {
  const charge = task.finalChargeCredits;
  await db.transaction(async (tx) => {
    const [account] = await tx
      .select({ balance: creditAccounts.balance })
      .from(creditAccounts)
      .where(eq(creditAccounts.userId, task.userId))
      .for("update");
    if (!account) return;

    const balanceAfter = account.balance + charge;
    const inserted = await tx
      .insert(creditLedger)
      .values({
        userId: task.userId,
        type: "generation_refund",
        amount: charge,
        balanceAfter,
        taskId: task.id,
        idempotencyKey: `task-refund:${task.id}`,
        metadata: { failureCode, taskKind: "decomposition" },
      })
      .onConflictDoNothing({ target: creditLedger.idempotencyKey })
      .returning({ id: creditLedger.id });

    if (inserted.length > 0) {
      await tx
        .update(creditAccounts)
        .set({
          balance: sql`${creditAccounts.balance} + ${charge}`,
          version: sql`${creditAccounts.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(creditAccounts.userId, task.userId));
    }

    await tx
      .update(tasks)
      .set({
        status: "failed",
        failureCode,
        inputBlobUrls: [],
        completedAt: new Date(),
      })
      .where(and(eq(tasks.id, task.id), eq(tasks.status, "processing")));
  });
}

export async function POST(request: Request) {
  let userId: string;
  let body: unknown;
  try {
    userId = await requireApiUser();
    body = await request.json();
  } catch (error) {
    if (error instanceof DecompositionSubmissionError) {
      return errorResponse(error.status, error.code, error.message);
    }
    return errorResponse(400, "INVALID_JSON", "The request body is invalid.");
  }

  const parsed = decompositionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "INVALID_DECOMPOSITION_REQUEST",
      parsed.error.issues[0]?.message ??
        "The decomposition request is invalid.",
    );
  }

  const input = parsed.data;
  const env = getServerEnv();

  try {
    const providerImage = await validateInputImage(userId, input.imageUrl);
    const quote = await getPricingQuote(decompositionPricingQuote);
    const charge = BigInt(quote.finalChargeCredits);

    const admitted = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
      );

      const [existing] = await tx
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            eq(tasks.clientIdempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1);
      if (existing) return { task: existing, duplicate: true };

      const [active] = await tx
        .select({ value: count() })
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            eq(tasks.status, "processing"),
            isNull(tasks.deletedAt),
          ),
        );
      if ((active?.value ?? 0) >= env.MAX_ACTIVE_TASKS_PER_USER) {
        throw new DecompositionSubmissionError(
          429,
          "TOO_MANY_ACTIVE_TASKS",
          "Wait for an active image task to finish.",
        );
      }

      const [account] = await tx
        .select({ balance: creditAccounts.balance })
        .from(creditAccounts)
        .where(eq(creditAccounts.userId, userId))
        .for("update");
      if (!account || account.balance < charge) {
        throw new DecompositionSubmissionError(
          402,
          "INSUFFICIENT_CREDITS",
          `You need ${charge} credits for this decomposition.`,
          {
            requiredCredits: charge.toString(),
            availableCredits: account?.balance.toString() ?? "0",
            pricingUrl: "/pricing",
          },
        );
      }

      const [task] = await tx
        .insert(tasks)
        .values({
          userId,
          taskKind: "decomposition",
          productModel: input.productModel,
          vendorModelId: getDecompositionVendorModelId(input.productModel),
          prompt: input.prompt,
          aspectRatio: "default",
          resolution: "1k",
          inputCount: 1,
          inputBlobUrls: [input.imageUrl],
          clientIdempotencyKey: input.idempotencyKey,
          priceBookVersion: quote.priceBookVersion,
          providerBaselineCredits: BigInt(quote.providerBaselineCredits),
          profitRate: quote.profitRate,
          discountRate: quote.discountRate,
          finalChargeCredits: charge,
        })
        .returning();

      const balanceAfter = account.balance - charge;
      await tx.insert(creditLedger).values({
        userId,
        type: "generation_precharge",
        amount: -charge,
        balanceAfter,
        taskId: task.id,
        idempotencyKey: `task-precharge:${task.id}`,
        metadata: {
          priceBookVersion: quote.priceBookVersion,
          taskKind: "decomposition",
        },
      });
      await tx
        .update(creditAccounts)
        .set({
          balance: balanceAfter,
          version: sql`${creditAccounts.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(creditAccounts.userId, userId));

      return { task, duplicate: false };
    });

    if (admitted.duplicate) {
      if (admitted.task.taskKind !== "decomposition") {
        throw new DecompositionSubmissionError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "This request key belongs to another task.",
        );
      }
      return NextResponse.json(serializeDecomposition(admitted.task), {
        headers: { "Cache-Control": "no-store" },
      });
    }

    let retainInput = false;
    try {
      const deadlineAt = Date.now() + EXECUTION_BUDGET_MS;
      const providerResult = await callVolcengineDecomposition(
        input,
        providerImage,
      );
      await db
        .update(tasks)
        .set({ providerRequestId: providerResult.providerRequestId })
        .where(
          and(eq(tasks.id, admitted.task.id), eq(tasks.status, "processing")),
        );

      const persisted = await persistDecompositionImages(
        admitted.task.id,
        providerResult.layers,
        deadlineAt,
      );
      const persistedByZIndex = new Map(
        persisted.map((layer) => [layer.zIndex, layer]),
      );
      const manifestLayers: DecompositionStoredLayer[] =
        providerResult.layers.map((layer) => {
          const stored = persistedByZIndex.get(layer.zIndex);
          if (!stored) {
            throw new GenerationProviderError(
              "OUTPUT_PERSISTENCE_FAILED",
              "A decomposed layer could not be saved.",
            );
          }
          return {
            zIndex: layer.zIndex,
            blobUrl: stored.url,
            width: stored.width,
            height: stored.height,
            outputFormat: layer.outputFormat,
            boundingBox: layer.boundingBox,
            name: layer.name,
            description: layer.description,
            recognizedText: layer.recognizedText,
          };
        });
      const manifest: DecompositionStoredManifest = {
        version: 1,
        layers: manifestLayers,
      };
      const background = manifestLayers[0];

      const [completed] = await db
        .update(tasks)
        .set({
          status: "succeeded",
          outputBlobUrl: background.blobUrl,
          outputWidth: background.width,
          outputHeight: background.height,
          decompositionManifest: manifest,
          providerRequestId: providerResult.providerRequestId,
          completedAt: new Date(),
        })
        .where(
          and(eq(tasks.id, admitted.task.id), eq(tasks.status, "processing")),
        )
        .returning();

      retainInput = true;
      return NextResponse.json(serializeDecomposition(completed), {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      });
    } catch (error) {
      const failureCode =
        error instanceof GenerationProviderError
          ? error.code
          : "DECOMPOSITION_FAILED";
      await refundFailedTask(admitted.task, failureCode);
      if (error instanceof GenerationProviderError) {
        throw new DecompositionSubmissionError(
          error.code === "CONTENT_REJECTED" ? 400 : 502,
          error.code,
          error.message,
        );
      }
      throw error;
    } finally {
      if (!retainInput && env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN) {
        await del(input.imageUrl, {
          token: env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN,
        }).catch((error) =>
          console.error("Decomposition input cleanup failed", {
            taskId: admitted.task.id,
            error,
          }),
        );
      }
    }
  } catch (error) {
    if (error instanceof DecompositionSubmissionError) {
      return errorResponse(
        error.status,
        error.code,
        error.message,
        error.details,
      );
    }
    console.error("Decomposition submission failed", { userId, error });
    return errorResponse(
      500,
      "DECOMPOSITION_FAILED",
      "The image could not be decomposed. Any charge was refunded.",
    );
  }
}
