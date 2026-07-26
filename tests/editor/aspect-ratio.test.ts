import { describe, expect, it } from "vitest";

import { closestEditorAspectRatio } from "@/lib/editor/aspect-ratio";

describe("closestEditorAspectRatio", () => {
  it.each([
    [1200, 1200, "1:1"],
    [1600, 1100, "4:3"],
    [1100, 1600, "3:4"],
    [1920, 1080, "16:9"],
    [1080, 1920, "9:16"],
  ] as const)("selects %s × %s as %s", (width, height, expectedRatio) => {
    expect(closestEditorAspectRatio(width, height)).toBe(expectedRatio);
  });

  it("rejects invalid image dimensions", () => {
    expect(() => closestEditorAspectRatio(0, 100)).toThrow(RangeError);
  });
});
