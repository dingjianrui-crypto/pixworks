import { describe, expect, it } from "vitest";

import {
  normalizedToProviderCoordinate,
  viewportPointToNormalized,
} from "@/lib/editor/coordinates";

describe("editor coordinates", () => {
  it("maps normalized positions to the provider 0-999 range", () => {
    expect(normalizedToProviderCoordinate(0)).toBe(0);
    expect(normalizedToProviderCoordinate(0.5)).toBe(500);
    expect(normalizedToProviderCoordinate(1)).toBe(999);
  });

  it("clamps coordinates outside the image", () => {
    expect(normalizedToProviderCoordinate(-2)).toBe(0);
    expect(normalizedToProviderCoordinate(3)).toBe(999);
  });

  it("removes the viewport transform before normalizing", () => {
    expect(
      viewportPointToNormalized({
        pointerX: 300,
        pointerY: 250,
        imageLeft: 100,
        imageTop: 50,
        effectiveScale: 2,
        naturalWidth: 400,
        naturalHeight: 200,
      }),
    ).toEqual({ x: 0.25, y: 0.5 });
  });
});
