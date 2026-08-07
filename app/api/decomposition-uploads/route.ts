import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth/config";
import { ensureUserProvisioned } from "@/lib/credits/provision-user";
import { getServerEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to upload images." } },
      { status: 401 },
    );
  }

  const env = getServerEnv();
  if (!env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      {
        error: {
          code: "UPLOADS_NOT_CONFIGURED",
          message: "Image uploads are not configured.",
        },
      },
      { status: 503 },
    );
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid upload request." } },
      { status: 400 },
    );
  }

  try {
    await ensureUserProvisioned(userId);
    const result = await handleUpload({
      request,
      body,
      token: env.PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async (pathname) => {
        const expectedPrefix = `inputs/${userId}/`;
        if (
          !pathname.startsWith(expectedPrefix) ||
          pathname.includes("..") ||
          !/^[a-zA-Z0-9._/-]+$/.test(pathname)
        ) {
          throw new Error("Invalid upload pathname.");
        }

        return {
          allowedContentTypes: ["image/jpeg", "image/png"],
          maximumSizeInBytes: env.MAX_DECOMPOSITION_UPLOAD_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
          validUntil: Date.now() + 15 * 60 * 1000,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Decomposition upload authorization failed", {
      userId,
      error,
    });
    return NextResponse.json(
      {
        error: {
          code: "UPLOAD_FAILED",
          message: "The image could not be uploaded.",
        },
      },
      { status: 400 },
    );
  }
}
