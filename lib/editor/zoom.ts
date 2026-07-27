type Size = {
  width: number;
  height: number;
};

function containedImageScale(naturalSize: Size, displaySize: Size) {
  if (
    naturalSize.width <= 0 ||
    naturalSize.height <= 0 ||
    displaySize.width <= 0 ||
    displaySize.height <= 0
  ) {
    throw new RangeError("Image sizes must be positive");
  }

  return Math.min(
    displaySize.width / naturalSize.width,
    displaySize.height / naturalSize.height,
  );
}

export function actualImageZoomPercentage(
  naturalSize: Size,
  displaySize: Size,
  relativeZoomPercentage: number,
) {
  if (relativeZoomPercentage <= 0) {
    throw new RangeError("Zoom must be positive");
  }

  return Math.max(
    1,
    Math.round(
      containedImageScale(naturalSize, displaySize) * relativeZoomPercentage,
    ),
  );
}

export function adjustRelativeZoomByActualPercentage(
  naturalSize: Size,
  displaySize: Size,
  relativeZoomPercentage: number,
  actualPercentageDelta: number,
) {
  if (relativeZoomPercentage <= 0) {
    throw new RangeError("Zoom must be positive");
  }

  const containedScale = containedImageScale(naturalSize, displaySize);
  const fittedActualPercentage = containedScale * 100;
  const currentActualPercentage = containedScale * relativeZoomPercentage;
  const minimumActualPercentage = fittedActualPercentage * 0.7;
  const nextActualPercentage = Math.min(
    100,
    Math.max(
      minimumActualPercentage,
      currentActualPercentage + actualPercentageDelta,
    ),
  );

  return nextActualPercentage / containedScale;
}
