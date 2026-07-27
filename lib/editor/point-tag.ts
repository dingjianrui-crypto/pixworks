type Point = {
  x: number;
  y: number;
};

export type PointTagGeometry = {
  label: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  pointer: {
    start: Point;
    end: Point;
    tip: Point;
  };
};

const LABEL_WIDTH = 92;
const LABEL_HEIGHT = 44;
const POINTER_DEPTH = 36;
const POINTER_BASE_WIDTH = 24;
const POINTER_INSET = 16;
const EDGE_PADDING = 8;
const TIP_GAP = 3;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function pointTagTextColor(backgroundColor: string) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(
    backgroundColor,
  );
  if (!match) return "#ffffff";

  const red = Number.parseInt(match[1], 16);
  const green = Number.parseInt(match[2], 16);
  const blue = Number.parseInt(match[3], 16);
  const perceivedBrightness = (red * 299 + green * 587 + blue * 114) / 1000;

  return perceivedBrightness >= 186 ? "#0f172a" : "#ffffff";
}

export function pointTagGeometry(
  point: Point,
  canvasSize: number,
): PointTagGeometry {
  const placeLabelOnRight = point.x <= canvasSize / 2;
  const labelX = clamp(
    placeLabelOnRight ? point.x + TIP_GAP : point.x - TIP_GAP - LABEL_WIDTH,
    EDGE_PADDING,
    canvasSize - EDGE_PADDING - LABEL_WIDTH,
  );
  const placeLabelAbove =
    point.y >= LABEL_HEIGHT + POINTER_DEPTH + EDGE_PADDING;
  const labelY = placeLabelAbove
    ? point.y - POINTER_DEPTH - LABEL_HEIGHT
    : point.y + POINTER_DEPTH;
  const pointerBaseStartX = placeLabelOnRight
    ? labelX + POINTER_INSET
    : labelX + LABEL_WIDTH - POINTER_INSET - POINTER_BASE_WIDTH;
  const pointerBaseY = placeLabelAbove ? labelY + LABEL_HEIGHT : labelY;

  return {
    label: {
      x: labelX,
      y: labelY,
      width: LABEL_WIDTH,
      height: LABEL_HEIGHT,
    },
    pointer: {
      start: { x: pointerBaseStartX, y: pointerBaseY },
      end: {
        x: pointerBaseStartX + POINTER_BASE_WIDTH,
        y: pointerBaseY,
      },
      tip: point,
    },
  };
}
