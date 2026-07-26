import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({ put: vi.fn() }));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    MAX_IMAGE_PIXELS: 36_000_000,
    PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN: "test-token",
  }),
}));

import { put } from "@vercel/blob";

import { persistGeneratedImage } from "@/lib/generation/storage";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.mocked(put).mockReset();
  vi.restoreAllMocks();
});

describe("persistGeneratedImage", () => {
  it("converts a response-body TimeoutError into a controlled persistence error", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      arrayBuffer: vi
        .fn()
        .mockRejectedValue(
          new DOMException(
            "The operation was aborted due to timeout",
            "TimeoutError",
          ),
        ),
    });

    await expect(
      persistGeneratedImage(
        "58434c74-f4ae-49a5-b315-27263e6b2f2a",
        "https://provider.example/generated.png",
        Date.now() + 1_000,
      ),
    ).rejects.toMatchObject({
      code: "OUTPUT_DOWNLOAD_FAILED",
      message: "Downloading the generated image timed out. Please retry.",
      name: "GenerationProviderError",
    });
  });

  it("uses a retryable, idempotent multipart upload", async () => {
    const image = await import("sharp").then(({ default: sharp }) =>
      sharp({
        create: {
          width: 2,
          height: 2,
          channels: 4,
          background: "#000000",
        },
      })
        .png()
        .toBuffer(),
    );
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(image, {
        headers: { "content-length": String(image.length) },
      }),
    );
    vi.mocked(put)
      .mockRejectedValueOnce(new Error("temporary storage failure"))
      .mockResolvedValueOnce({
        url: "https://private.example/outputs/task-id.png",
        downloadUrl: "https://private.example/outputs/task-id.png?download=1",
        pathname: "outputs/task-id.png",
        contentType: "image/png",
        contentDisposition: 'inline; filename="task-id.png"',
      });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      persistGeneratedImage(
        "task-id",
        "https://provider.example/generated.png",
        Date.now() + 5_000,
      ),
    ).resolves.toMatchObject({
      url: "https://private.example/outputs/task-id.png",
      width: 2,
      height: 2,
    });

    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenLastCalledWith(
      "outputs/task-id.png",
      expect.any(Buffer),
      expect.objectContaining({
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        multipart: true,
      }),
    );
  });

  it("returns a controlled error after both storage attempts fail", async () => {
    const image = await import("sharp").then(({ default: sharp }) =>
      sharp({
        create: {
          width: 2,
          height: 2,
          channels: 4,
          background: "#000000",
        },
      })
        .png()
        .toBuffer(),
    );
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(image));
    vi.mocked(put).mockRejectedValue(new Error("storage unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      persistGeneratedImage(
        "task-id",
        "https://provider.example/generated.png",
        Date.now() + 5_000,
      ),
    ).rejects.toMatchObject({
      code: "OUTPUT_STORAGE_FAILED",
      message: "The generated image could not be saved.",
      name: "GenerationProviderError",
    });
    expect(put).toHaveBeenCalledTimes(2);
  });
});
