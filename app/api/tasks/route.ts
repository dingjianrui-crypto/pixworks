import { del, head } from "@vercel/blob";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/config";
import { ensureUserProvisioned } from "@/lib/credits/provision-user";
import { db } from "@/lib/db";
import {
  creditAccounts,
  creditLedger,
  tasks,
  type Task,
} from "@/lib/db/schema";
import { getServerEnv } from "@/lib/env";
import {
  generationRequestSchema,
  type GenerationTaskResponse,
  operationForInputCount,
} from "@/lib/generation/contracts";
import {
  callBytePlus,
  GenerationProviderError,
} from "@/lib/generation/provider";
import { persistGeneratedImage } from "@/lib/generation/storage";
import { getPricingQuote } from "@/lib/pricing/quote";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const GENERATION_EXECUTION_BUDGET_MS = 280_000;

class TaskSubmissionError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "TaskSubmissionError";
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

function serializeTask(task: Task): GenerationTaskResponse {
  return {
    id: task.id,
    status: task.status,
    taskKind: task.taskKind as GenerationTaskResponse["taskKind"],
    productModel: task.productModel as GenerationTaskResponse["productModel"],
    prompt: task.prompt,
    aspectRatio: task.aspectRatio as GenerationTaskResponse["aspectRatio"],
    resolution: task.resolution as GenerationTaskResponse["resolution"],
    inputCount: task.inputCount,
    referenceImageUrls: task.inputBlobUrls,
    finalChargeCredits: task.finalChargeCredits.toString(),
    imageUrl:
      task.status === "succeeded" ? `/api/tasks/${task.id}/image` : null,
    width: task.outputWidth,
    height: task.outputHeight,
    failureCode: task.failureCode,
    createdAt: task.createdAt.toISOString(),
  };
}

async function requireApiUser() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new TaskSubmissionError(401, "UNAUTHORIZED", "Sign in to generate.");
  }
  await ensureUserProvisioned(userId);
  return userId;
}

async function validateReferenceImages(userId: string, imageUrls: string[]) {
  if (imageUrls.length === 0) return;

  const env = getServerEnv();
  const token = env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new TaskSubmissionError(
      503,
      "UPLOADS_NOT_CONFIGURED",
      "Reference image uploads are not configured.",
    );
  }

  await Promise.all(
    imageUrls.map(async (imageUrl) => {
      const url = new URL(imageUrl);
      const expectedPrefix = `/inputs/${userId}/`;
      if (
        url.protocol !== "https:" ||
        !decodeURIComponent(url.pathname).startsWith(expectedPrefix)
      ) {
        throw new TaskSubmissionError(
          400,
          "INVALID_REFERENCE_IMAGE",
          "A reference image does not belong to this account.",
        );
      }

      let metadata;
      try {
        metadata = await head(imageUrl, { token });
      } catch {
        throw new TaskSubmissionError(
          400,
          "INVALID_REFERENCE_IMAGE",
          "A reference image is unavailable.",
        );
      }

      if (
        !["image/jpeg", "image/png", "image/webp"].includes(
          metadata.contentType,
        ) ||
        metadata.size > env.MAX_UPLOAD_BYTES
      ) {
        throw new TaskSubmissionError(
          400,
          "INVALID_REFERENCE_IMAGE",
          "A reference image has an unsupported type or size.",
        );
      }
    }),
  );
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
        metadata: { failureCode },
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

export async function GET() {
  let userId: string;
  try {
    userId = await requireApiUser();
  } catch (error) {
    if (error instanceof TaskSubmissionError) {
      return errorResponse(error.status, error.code, error.message);
    }
    throw error;
  }

  const rows = await db.query.tasks.findMany({
    where: and(eq(tasks.userId, userId), isNull(tasks.deletedAt)),
    orderBy: (table, { desc }) => [desc(table.createdAt), desc(table.id)],
    limit: 20,
  });

  return NextResponse.json(
    { tasks: rows.map(serializeTask) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  let userId: string;
  let body: unknown;
  try {
    userId = await requireApiUser();
    body = await request.json();
  } catch (error) {
    if (error instanceof TaskSubmissionError) {
      return errorResponse(error.status, error.code, error.message);
    }
    return errorResponse(400, "INVALID_JSON", "The request body is invalid.");
  }

  const parsed = generationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "INVALID_GENERATION_REQUEST",
      parsed.error.issues[0]?.message ?? "The generation request is invalid.",
    );
  }

  const input = parsed.data;
  const env = getServerEnv();

  try {
    await validateReferenceImages(userId, input.imageUrls);
    const quote = await getPricingQuote({
      productModel: input.productModel,
      operation:
        input.operation ?? operationForInputCount(input.imageUrls.length),
      resolution: input.resolution,
      inputCount: input.imageUrls.length,
    });
    const charge = BigInt(quote.finalChargeCredits);
    const vendorModelId =
      input.productModel === "pixworks_4"
        ? env.BYTEPLUS_LITE_MODEL_ID
        : env.BYTEPLUS_PRO_MODEL_ID;

    if (!vendorModelId) {
      throw new TaskSubmissionError(
        503,
        "GENERATION_NOT_CONFIGURED",
        "Image generation is not configured.",
      );
    }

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
        throw new TaskSubmissionError(
          429,
          "TOO_MANY_ACTIVE_TASKS",
          "Wait for an active generation to finish.",
        );
      }

      const [account] = await tx
        .select({ balance: creditAccounts.balance })
        .from(creditAccounts)
        .where(eq(creditAccounts.userId, userId))
        .for("update");
      if (!account || account.balance < charge) {
        throw new TaskSubmissionError(
          402,
          "INSUFFICIENT_CREDITS",
          `You need ${charge} credits for this generation.`,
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
          taskKind: input.operation === "editor" ? "editor" : "generation",
          productModel: input.productModel,
          vendorModelId,
          prompt: input.prompt,
          aspectRatio: input.aspectRatio,
          resolution: input.resolution,
          inputCount: input.imageUrls.length,
          inputBlobUrls: input.imageUrls,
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
        metadata: { priceBookVersion: quote.priceBookVersion },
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
      return NextResponse.json(serializeTask(admitted.task), {
        headers: { "Cache-Control": "no-store" },
      });
    }

    let retainReferenceImages = false;
    try {
      const generationDeadlineAt = Date.now() + GENERATION_EXECUTION_BUDGET_MS;
      const providerResult = await callBytePlus(input);
      await db
        .update(tasks)
        .set({ providerRequestId: providerResult.providerRequestId })
        .where(
          and(eq(tasks.id, admitted.task.id), eq(tasks.status, "processing")),
        );
      const output = await persistGeneratedImage(
        admitted.task.id,
        providerResult.url,
        generationDeadlineAt,
      );
      const [completed] = await db
        .update(tasks)
        .set({
          status: "succeeded",
          outputBlobUrl: output.url,
          outputWidth: output.width,
          outputHeight: output.height,
          providerRequestId: providerResult.providerRequestId,
          completedAt: new Date(),
        })
        .where(
          and(eq(tasks.id, admitted.task.id), eq(tasks.status, "processing")),
        )
        .returning();

      retainReferenceImages = true;
      return NextResponse.json(serializeTask(completed), {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      });
    } catch (error) {
      const failureCode =
        error instanceof GenerationProviderError
          ? error.code
          : "GENERATION_FAILED";
      await refundFailedTask(admitted.task, failureCode);
      if (error instanceof GenerationProviderError) {
        throw new TaskSubmissionError(
          error.code === "CONTENT_REJECTED" ? 400 : 502,
          error.code,
          error.message,
        );
      }
      throw error;
    } finally {
      if (
        !retainReferenceImages &&
        input.imageUrls.length > 0 &&
        env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN
      ) {
        await del(input.imageUrls, {
          token: env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN,
        }).catch((error) =>
          console.error("Temporary reference cleanup failed", {
            taskId: admitted.task.id,
            error,
          }),
        );
      }
    }
  } catch (error) {
    if (error instanceof TaskSubmissionError) {
      return errorResponse(
        error.status,
        error.code,
        error.message,
        error.details,
      );
    }
    console.error("Generation submission failed", { userId, error });
    return errorResponse(
      500,
      "GENERATION_FAILED",
      "The image could not be generated. Any charge was refunded.",
    );
  }
}
