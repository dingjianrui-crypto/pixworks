type Point = { x: number; y: number };

export type LayerBounds = Point & {
  canvasWidth: number;
  canvasHeight: number;
};

type ResizeEdge = "left" | "right" | "top" | "bottom";

export function getResizeEdge(bounds: LayerBounds, pointer: Point): ResizeEdge {
  const left = Math.abs(pointer.x - bounds.x);
  const right = Math.abs(pointer.x - bounds.x - bounds.canvasWidth);
  const top = Math.abs(pointer.y - bounds.y);
  const bottom = Math.abs(pointer.y - bounds.y - bounds.canvasHeight);

  if (Math.min(left, right) <= Math.min(top, bottom)) {
    return left <= right ? "left" : "right";
  }
  return top <= bottom ? "top" : "bottom";
}

export function resizeLayer(
  bounds: LayerBounds,
  edge: ResizeEdge,
  delta: Point,
  minSide: number,
): LayerBounds {
  const { x, y, canvasWidth, canvasHeight } = bounds;
  const horizontal = edge === "left" || edge === "right";
  const change = horizontal ? delta.x : delta.y;
  const direction = edge === "left" || edge === "top" ? -1 : 1;
  const axisSize = horizontal ? canvasWidth : canvasHeight;
  const shortSide = Math.min(canvasWidth, canvasHeight);
  const scale = Math.max(
    Math.min(1, minSide / shortSide),
    1 + (direction * change) / axisSize,
  );
  const width = canvasWidth * scale;
  const height = canvasHeight * scale;

  // Keep the midpoint of the opposite edge fixed.
  return {
    x:
      x +
      (canvasWidth - width) * (horizontal ? (edge === "left" ? 1 : 0) : 0.5),
    y:
      y + (canvasHeight - height) * (horizontal ? 0.5 : edge === "top" ? 1 : 0),
    canvasWidth: width,
    canvasHeight: height,
  };
}
