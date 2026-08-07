import { get } from "@vercel/blob";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/config";
import { db } from "@/lib/db";
import { tasks } from "@/lib/db/schema";
import { getServerEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ taskId: string; zIndex: string }> },
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { taskId, zIndex: rawZIndex } = await context.params;
  const zIndex = Number(rawZIndex);
  if (!Number.isInteger(zIndex) || zIndex < 0 || zIndex > 16) {
    return NextResponse.json({ error: "Layer not found" }, { status: 404 });
  }

  const [task] = await db
    .select({ manifest: tasks.decompositionManifest })
    .from(tasks)
    .where(
      and(
        eq(tasks.id, taskId),
        eq(tasks.userId, userId),
        eq(tasks.taskKind, "decomposition"),
        eq(tasks.status, "succeeded"),
        isNull(tasks.deletedAt),
      ),
    )
    .limit(1);
  const layer = task?.manifest?.layers.find((item) => item.zIndex === zIndex);
  if (!layer) {
    return NextResponse.json({ error: "Layer not found" }, { status: 404 });
  }

  const token = getServerEnv().PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "Image storage is unavailable" },
      { status: 503 },
    );
  }

  const range = request.headers.get("range");
  const result = await get(layer.blobUrl, {
    access: "private",
    token,
    headers: range ? { Range: range } : undefined,
  });
  if (!result || result.statusCode !== 200) {
    return NextResponse.json({ error: "Layer not found" }, { status: 404 });
  }

  return new Response(result.stream, {
    headers: {
      "Cache-Control": "private, max-age=3600",
      "Content-Type": result.blob.contentType,
      ETag: result.blob.etag,
    },
  });
}
