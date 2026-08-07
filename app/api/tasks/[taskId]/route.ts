import { del } from "@vercel/blob";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/config";
import { db } from "@/lib/db";
import { tasks } from "@/lib/db/schema";
import { getServerEnv } from "@/lib/env";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ taskId: string }> },
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { taskId } = await context.params;
  const [task] = await db
    .select({
      status: tasks.status,
      outputBlobUrl: tasks.outputBlobUrl,
      decompositionManifest: tasks.decompositionManifest,
      inputBlobUrls: tasks.inputBlobUrls,
    })
    .from(tasks)
    .where(
      and(
        eq(tasks.id, taskId),
        eq(tasks.userId, userId),
        isNull(tasks.deletedAt),
      ),
    )
    .limit(1);

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }
  if (task.status === "processing") {
    return NextResponse.json(
      { error: "A processing task cannot be deleted yet." },
      { status: 409 },
    );
  }

  await db
    .update(tasks)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(tasks.id, taskId),
        eq(tasks.userId, userId),
        isNull(tasks.deletedAt),
      ),
    );

  const token = getServerEnv().PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN;
  const privateBlobUrls = [
    task.outputBlobUrl,
    ...(task.decompositionManifest?.layers.map((layer) => layer.blobUrl) ?? []),
  ].filter((url): url is string => Boolean(url));
  if (privateBlobUrls.length > 0 && token) {
    await del([...new Set(privateBlobUrls)], { token }).catch((error) =>
      console.error("Task image cleanup failed", { taskId, error }),
    );
  }

  const publicToken = getServerEnv().PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN;
  if (task.inputBlobUrls.length > 0 && publicToken) {
    await del(task.inputBlobUrls, { token: publicToken }).catch((error) =>
      console.error("Task reference cleanup failed", { taskId, error }),
    );
  }

  return new Response(null, { status: 204 });
}
