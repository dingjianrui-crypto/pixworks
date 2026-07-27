import { describe, expect, it } from "vitest";

import { pointTagGeometry, pointTagTextColor } from "@/lib/editor/point-tag";

describe("pointTagGeometry", () => {
  it("places a left-side point below a label that extends right", () => {
    expect(pointTagGeometry({ x: 250, y: 500 }, 1000)).toEqual({
      label: { x: 253, y: 420, width: 92, height: 44 },
      pointer: {
        start: { x: 269, y: 464 },
        end: { x: 293, y: 464 },
        tip: { x: 250, y: 500 },
      },
    });
  });

  it("places a right-side point below a label that extends left", () => {
    expect(pointTagGeometry({ x: 750, y: 500 }, 1000)).toEqual({
      label: { x: 655, y: 420, width: 92, height: 44 },
      pointer: {
        start: { x: 707, y: 464 },
        end: { x: 731, y: 464 },
        tip: { x: 750, y: 500 },
      },
    });
  });

  it("moves the label below points near the top edge", () => {
    expect(pointTagGeometry({ x: 250, y: 40 }, 1000)).toEqual({
      label: { x: 253, y: 76, width: 92, height: 44 },
      pointer: {
        start: { x: 269, y: 76 },
        end: { x: 293, y: 76 },
        tip: { x: 250, y: 40 },
      },
    });
  });

  it("keeps labels inside the horizontal canvas edges", () => {
    expect(pointTagGeometry({ x: 0, y: 500 }, 1000).label.x).toBe(8);
    expect(pointTagGeometry({ x: 1000, y: 500 }, 1000).label.x).toBe(900);
  });
});

describe("pointTagTextColor", () => {
  it("uses white text for the darker toolbar colors", () => {
    expect(pointTagTextColor("#3b82f6")).toBe("#ffffff");
    expect(pointTagTextColor("#d946ef")).toBe("#ffffff");
  });

  it("uses dark text for light toolbar colors", () => {
    expect(pointTagTextColor("#facc15")).toBe("#0f172a");
    expect(pointTagTextColor("#f8fafc")).toBe("#0f172a");
  });
});
