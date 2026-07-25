import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({ put: vi.fn() }));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    MAX_IMAGE_PIXELS: 36_000_000,
    PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN: "test-token",
  }),
}));

import { persistGeneratedImage } from "@/lib/generation/storage";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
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
});
