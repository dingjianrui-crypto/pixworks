import { describe, expect, it } from "vitest";

import { getResizeEdge, resizeLayer } from "@/lib/decomposition/resize";

const bounds = { x: 100, y: 200, canvasWidth: 120, canvasHeight: 60 };

describe("resizeLayer", () => {
  it.each([
    { pointer: { x: 100, y: 230 }, delta: { x: -60, y: 0 }, x: 40, y: 185 },
    { pointer: { x: 220, y: 230 }, delta: { x: 60, y: 0 }, x: 100, y: 185 },
    { pointer: { x: 160, y: 200 }, delta: { x: 0, y: -30 }, x: 70, y: 170 },
    { pointer: { x: 160, y: 260 }, delta: { x: 0, y: 30 }, x: 70, y: 200 },
  ])(
    "preserves the aspect ratio when dragging from $pointer",
    ({ pointer, delta, x, y }) => {
      expect(
        resizeLayer(bounds, getResizeEdge(bounds, pointer), delta, 16),
      ).toEqual({
        x,
        y,
        canvasWidth: 180,
        canvasHeight: 90,
      });
    },
  );

  it("keeps the layer visible when the pointer crosses the opposite edge", () => {
    const resized = resizeLayer(bounds, "right", { x: -160, y: 0 }, 16);
    expect(resized).toEqual({
      x: 100,
      y: 222,
      canvasWidth: 32,
      canvasHeight: 16,
    });
  });
});
