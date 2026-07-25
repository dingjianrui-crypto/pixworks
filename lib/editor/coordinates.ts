export function clampUnit(value: number) {
  return Math.min(1, Math.max(0, value));
}

export function normalizedToProviderCoordinate(value: number) {
  return Math.min(999, Math.max(0, Math.round(clampUnit(value) * 999)));
}

export function viewportPointToNormalized({
  pointerX,
  pointerY,
  imageLeft,
  imageTop,
  effectiveScale,
  naturalWidth,
  naturalHeight,
}: {
  pointerX: number;
  pointerY: number;
  imageLeft: number;
  imageTop: number;
  effectiveScale: number;
  naturalWidth: number;
  naturalHeight: number;
}) {
  if (
    effectiveScale <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    throw new RangeError("Image dimensions and scale must be positive");
  }

  return {
    x: clampUnit(
      (pointerX - imageLeft) / effectiveScale / naturalWidth,
    ),
    y: clampUnit(
      (pointerY - imageTop) / effectiveScale / naturalHeight,
    ),
  };
}
