import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    VOLCENGINE_ARK_API_KEY: "test-key",
    VOLCENGINE_ARK_BASE_URL: "https://ark.example/api/v3",
    VOLCENGINE_DECOMPOSITION_MODEL_ID: "seedream-test-model",
  }),
}));

import { callVolcengineDecomposition } from "@/lib/decomposition/provider";

const originalFetch = globalThis.fetch;
const input = {
  imageUrl: "https://blob.example/inputs/user/source.png",
  prompt: "",
  idempotencyKey: "6d6e896d-7a0a-4cce-bbfc-e197379172c4",
};

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("callVolcengineDecomposition", () => {
  it("uses the decomposition-only provider contract and parses layers", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              url: "https://provider.example/background.png",
              size: "2048x1536",
              output_format: "png",
              z_index: 0,
            },
            {
              url: "https://provider.example/subject.png",
              size: "1024x1024",
              output_format: "png",
              z_index: 1,
              bounding_box: {
                absolute: [200, 100, 900, 1200],
                normalized: [98, 65, 439, 781],
              },
              name: "Product",
              description: "The isolated product.",
            },
          ],
        }),
        { headers: { "x-request-id": "request-1" } },
      ),
    );

    const result = await callVolcengineDecomposition(input);
    expect(result).toMatchObject({
      providerRequestId: "request-1",
      layers: [
        { zIndex: 0, boundingBox: null },
        {
          zIndex: 1,
          name: "Product",
          boundingBox: { absolute: [200, 100, 900, 1200] },
        },
      ],
    });

    const request = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(request[0]).toBe("https://ark.example/api/v3/images/generations");
    const payload = JSON.parse(String((request[1] as RequestInit).body));
    expect(payload).toMatchObject({
      model: "seedream-test-model",
      image: input.imageUrl,
      size: "auto",
      output_format: "png",
      layer_decomposition: true,
      watermark: false,
      optimize_prompt_options: { mode: "standard" },
    });
    expect(payload).not.toHaveProperty("prompt");
    expect(payload).not.toHaveProperty("stream");
    expect(payload).not.toHaveProperty("sequential_image_generation");
  });

  it("rejects a layer without bounding-box metadata", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              url: "https://provider.example/background.png",
              size: "1024x1024",
              output_format: "png",
              z_index: 0,
            },
            {
              url: "https://provider.example/layer.png",
              size: "1024x1024",
              output_format: "png",
              z_index: 1,
              name: "Layer",
              description: "Missing coordinates",
            },
          ],
        }),
      ),
    );

    await expect(callVolcengineDecomposition(input)).rejects.toMatchObject({
      code: "INVALID_PROVIDER_OUTPUT",
    });
  });
});
