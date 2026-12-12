import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    VOLCENGINE_ARK_API_KEY: "test-key",
    VOLCENGINE_ARK_BASE_URL: "https://ark.example/api/v3",
    VOLCENGINE_DECOMPOSITION_MODEL_ID: "seedream-test-model",
    VOLCENGINE_SEEDREAM_55_MODEL_ID: "seedream-55-test-model",
  }),
}));

import { decompositionRequestSchema } from "@/lib/decomposition/contracts";
import { callVolcengineDecomposition } from "@/lib/decomposition/provider";

const originalFetch = globalThis.fetch;
const requestInput = {
  imageUrl: "https://blob.example/inputs/user/source.png",
  prompt: "",
  idempotencyKey: "6d6e896d-7a0a-4cce-bbfc-e197379172c4",
};
const input = decompositionRequestSchema.parse({
  ...requestInput,
  productModel: "pixworks_4_pro",
});
const providerImage = "data:image/png;base64,c2FtcGxl";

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

    const result = await callVolcengineDecomposition(input, providerImage);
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
      image: providerImage,
      size: "auto",
      output_format: "png",
      layer_decomposition: true,
      watermark: false,
      optimize_prompt_options: { mode: "standard" },
    });
    expect(payload).not.toHaveProperty("prompt");
    expect(payload).not.toHaveProperty("stream");
    expect(payload).not.toHaveProperty("sequential_image_generation");
    expect(payload).not.toHaveProperty("layer_decomposition_options");
  });

  it("sends Seedream 5.5 options and parses a 100-image response with OCR", async () => {
    const data = Array.from({ length: 100 }, (_, zIndex) => ({
      url: `https://provider.example/${zIndex}.png`,
      size: "1024x1024",
      output_format: "png",
      z_index: zIndex,
      name: "Text",
      description: "A text layer.",
      bounding_box: {
        absolute: [0, 0, 512, 512],
        normalized: [0, 0, 500, 500],
      },
      text_recognition:
        zIndex === 1 ? { text: "First line\nSecond line" } : undefined,
    }));
    const fetchImage = vi.fn().mockResolvedValue(Response.json({ data }));
    globalThis.fetch = fetchImage;

    const result = await callVolcengineDecomposition(
      decompositionRequestSchema.parse({
        ...input,
        productModel: "pixworks_4_5",
        maxImages: 100,
        textRecognition: true,
      }),
      providerImage,
    );

    expect(JSON.parse(fetchImage.mock.calls[0][1].body)).toMatchObject({
      model: "seedream-55-test-model",
      image: providerImage,
      layer_decomposition: true,
      layer_decomposition_options: { max_images: 100, text_recognition: true },
    });
    expect(result.layers).toHaveLength(100);
    expect(result.layers[1].recognizedText).toBe("First line\nSecond line");
    expect(result.layers[2].recognizedText).toBeUndefined();
  });

  it("rejects unsupported models, out-of-range limits, and 5.5-only options on Pro", () => {
    expect(
      decompositionRequestSchema.safeParse({
        ...requestInput,
        productModel: "unconfigured-model",
      }).success,
    ).toBe(false);
    expect(
      decompositionRequestSchema.safeParse({
        ...requestInput,
        productModel: "pixworks_4_5",
        maxImages: 101,
      }).success,
    ).toBe(false);
    expect(
      decompositionRequestSchema.safeParse({
        ...requestInput,
        productModel: "pixworks_4_pro",
        textRecognition: true,
      }).success,
    ).toBe(false);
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

    await expect(
      callVolcengineDecomposition(input, providerImage),
    ).rejects.toMatchObject({
      code: "INVALID_PROVIDER_OUTPUT",
    });
  });
});
