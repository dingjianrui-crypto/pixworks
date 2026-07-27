import { describe, expect, it } from "vitest";

import {
  actualImageZoomPercentage,
  adjustRelativeZoomByActualPercentage,
} from "@/lib/editor/zoom";

describe("actualImageZoomPercentage", () => {
  it("reports the fitted scale relative to the original image", () => {
    expect(
      actualImageZoomPercentage(
        { width: 2000, height: 1500 },
        { width: 760, height: 570 },
        100,
      ),
    ).toBe(38);
  });

  it("includes the user's relative zoom adjustment", () => {
    expect(
      actualImageZoomPercentage(
        { width: 2000, height: 1500 },
        { width: 760, height: 570 },
        150,
      ),
    ).toBe(57);
  });

  it("uses the contained image dimension when rounding affects the fit", () => {
    expect(
      actualImageZoomPercentage(
        { width: 1600, height: 900 },
        { width: 760, height: 427 },
        100,
      ),
    ).toBe(47);
  });

  it("rejects invalid dimensions", () => {
    expect(() =>
      actualImageZoomPercentage(
        { width: 0, height: 900 },
        { width: 760, height: 427 },
        100,
      ),
    ).toThrow(RangeError);
  });
});

describe("adjustRelativeZoomByActualPercentage", () => {
  const naturalSize = { width: 2000, height: 1500 };
  const displaySize = { width: 640, height: 480 };

  it("changes the actual scale in ten-point steps", () => {
    const relativeZoom = adjustRelativeZoomByActualPercentage(
      naturalSize,
      displaySize,
      100,
      10,
    );

    expect(
      actualImageZoomPercentage(naturalSize, displaySize, relativeZoom),
    ).toBe(42);
  });

  it("allows a fitted image to reach its original size", () => {
    const relativeZoom = adjustRelativeZoomByActualPercentage(
      naturalSize,
      displaySize,
      300,
      10,
    );

    expect(relativeZoom).toBeCloseTo(312.5);
    expect(
      actualImageZoomPercentage(naturalSize, displaySize, relativeZoom),
    ).toBe(100);
  });

  it("does not upscale beyond the original image size", () => {
    const relativeZoom = adjustRelativeZoomByActualPercentage(
      naturalSize,
      displaySize,
      312.5,
      10,
    );

    expect(relativeZoom).toBeCloseTo(312.5);
  });

  it("retains the previous 70% fit zoom-out floor", () => {
    const relativeZoom = adjustRelativeZoomByActualPercentage(
      naturalSize,
      displaySize,
      70,
      -10,
    );

    expect(relativeZoom).toBeCloseTo(70);
  });
});
