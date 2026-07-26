export const editorAspectRatios = [
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
] as const;

export type EditorAspectRatio = (typeof editorAspectRatios)[number];

function ratioValue(ratio: EditorAspectRatio) {
  const [width, height] = ratio.split(":").map(Number);
  return width / height;
}

export function closestEditorAspectRatio(
  width: number,
  height: number,
): EditorAspectRatio {
  if (width <= 0 || height <= 0) {
    throw new RangeError("Image dimensions must be positive");
  }

  const imageRatio = width / height;
  return editorAspectRatios.reduce((closest, candidate) => {
    const closestDistance = Math.abs(
      Math.log(imageRatio / ratioValue(closest)),
    );
    const candidateDistance = Math.abs(
      Math.log(imageRatio / ratioValue(candidate)),
    );
    return candidateDistance < closestDistance ? candidate : closest;
  });
}
