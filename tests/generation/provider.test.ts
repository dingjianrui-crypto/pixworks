import { afterEach, describe, expect, it, vi } from "vitest";

import { getServerEnv } from "@/lib/env";
import { generationRequestSchema } from "@/lib/generation/contracts";
import {
  generateImage,
  getGenerationProviderConfig,
} from "@/lib/generation/provider";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("image generation provider", () => {
  it("routes Pixworks AI 4.5 to Volcengine and uses its documented payload", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/pixworks");
    vi.stubEnv("AUTH_SECRET", "synthetic-test-auth-secret-with-32-characters");
    vi.stubEnv("AUTH_GOOGLE_ID", "fixture-google-id");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "fixture-google-secret");
    vi.stubEnv("VOLCENGINE_ARK_API_KEY", "fixture-volcengine-key");
    vi.stubEnv("VOLCENGINE_ARK_BASE_URL", undefined);
    vi.stubEnv("VOLCENGINE_SEEDREAM_55_MODEL_ID", undefined);
    vi.stubEnv("BYTEPLUS_ARK_API_KEY", "fixture-byteplus-key");

    const imageUrls = [
      "https://example.com/input.png",
      "https://example.com/reference.png",
    ];
    const outputUrl = "https://example.com/generated.png";
    const fetchImage = vi.fn().mockResolvedValue(
      Response.json(
        { data: [{ url: outputUrl }] },
        {
          headers: { "x-request-id": "fixture-request-id" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchImage);

    const input = generationRequestSchema.parse({
      productModel: "pixworks_4_5",
      prompt: "A studio product photograph",
      aspectRatio: "16:9",
      resolution: "1.5k",
      imageUrls,
      idempotencyKey: "6d6e896d-7a0a-4cce-bbfc-e197379172c4",
    });
    const provider = getGenerationProviderConfig(
      input.productModel,
      getServerEnv(),
    );
    expect(provider).not.toBeNull();
    if (!provider) throw new Error("Missing fixture provider");

    expect(await generateImage(input, provider)).toEqual({
      url: outputUrl,
      providerRequestId: "fixture-request-id",
    });
    const [[url, options]] = fetchImage.mock.calls;
    expect(url).toBe(
      "https://ark.cn-beijing.volces.com/api/v3/images/generations",
    );
    expect(options.headers.Authorization).toBe("Bearer fixture-volcengine-key");
    expect(JSON.parse(options.body)).toEqual({
      model: "doubao-seedream-5-5-261028",
      prompt: input.prompt,
      size: "2048x1152",
      image: imageUrls,
      output_format: "png",
      response_format: "url",
      watermark: false,
    });
  });
});
