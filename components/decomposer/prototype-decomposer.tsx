"use client";

/* eslint-disable @next/next/no-img-element */

import { upload } from "@vercel/blob/client";
import {
  Eye,
  EyeOff,
  GripVertical,
  Hand,
  ImagePlus,
  Redo2,
  Save,
  Undo2,
} from "lucide-react";
import NextImage from "next/image";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Group, Image as KonvaImage, Layer, Rect, Stage } from "react-konva";
import type Konva from "konva";

import {
  decompositionImageLimits,
  decompositionPricingQuote,
  defaultDecompositionModel,
  type DecompositionLayerResponse,
  type DecompositionModel,
  type DecompositionTaskResponse,
} from "@/lib/decomposition/contracts";
import {
  getResizeEdge,
  resizeLayer,
  type LayerBounds,
} from "@/lib/decomposition/resize";
import type { PricingQuoteResponse } from "@/lib/pricing/contracts";

type Size = { width: number; height: number };
type Point = { x: number; y: number };
type CanvasLayer = DecompositionLayerResponse &
  LayerBounds & {
    visible: boolean;
    order: number;
  };

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;
const MIN_IMAGE_PIXELS = 512 * 512;
const MAX_IMAGE_PIXELS = 36_000_000;

function useCanvasImage(source: string) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const nextImage = new window.Image();
    nextImage.decoding = "async";
    nextImage.onload = () => setImage(nextImage);
    nextImage.onerror = () => setImage(null);
    nextImage.src = source;
    return () => {
      nextImage.onload = null;
      nextImage.onerror = null;
    };
  }, [source]);

  return image;
}

function SourceCanvasImage({ source, size }: { source: string; size: Size }) {
  const image = useCanvasImage(source);
  return image ? (
    <KonvaImage
      height={size.height}
      image={image}
      listening={false}
      width={size.width}
      x={0}
      y={0}
    />
  ) : null;
}

function DecomposedCanvasImage({
  layer,
  panMode,
  selected,
  onDragEnd,
  onDragMove,
  onDragStart,
  onSelect,
}: {
  layer: CanvasLayer;
  panMode: boolean;
  selected: boolean;
  onDragEnd: (position: Point) => void;
  onDragMove: (position: Point) => void;
  onDragStart: () => void;
  onSelect: () => void;
}) {
  const image = useCanvasImage(layer.imageUrl);
  if (!image || !layer.visible) return null;

  const movable = selected && layer.boundingBox !== null;
  return (
    <Group
      draggable={movable}
      listening={!panMode || selected}
      onClick={(event) => {
        event.cancelBubble = true;
        onSelect();
      }}
      onDragEnd={(event) => {
        event.cancelBubble = true;
        onDragEnd({
          x: event.currentTarget.x(),
          y: event.currentTarget.y(),
        });
      }}
      onDragMove={(event) => {
        event.cancelBubble = true;
        onDragMove(event.currentTarget.position());
      }}
      onDragStart={(event) => {
        event.cancelBubble = true;
        onDragStart();
        onSelect();
      }}
      onTap={(event) => {
        event.cancelBubble = true;
        onSelect();
      }}
      x={layer.x}
      y={layer.y}
    >
      <KonvaImage
        height={layer.canvasHeight}
        image={image}
        width={layer.canvasWidth}
        x={0}
        y={0}
      />
    </Group>
  );
}

function LayerResizeArea({
  layer,
  displayBounds,
  canvasScale,
  onPreview,
  onCommit,
}: {
  layer: CanvasLayer;
  displayBounds: LayerBounds;
  canvasScale: number;
  onPreview: (bounds: LayerBounds | null) => void;
  onCommit: (bounds: LayerBounds) => void;
}) {
  const borderRef = useRef<Konva.Rect>(null);
  const cursorCanvas = useRef<HTMLCanvasElement | null>(null);
  const start = useRef<{
    pointer: Point;
    edge: ReturnType<typeof getResizeEdge>;
  } | null>(null);

  useEffect(
    () => () => {
      if (cursorCanvas.current) cursorCanvas.current.style.cursor = "";
    },
    [],
  );

  function startResize(event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    event.cancelBubble = true;
    const pointer = event.currentTarget
      .getParent()
      ?.getRelativePointerPosition();
    start.current = pointer
      ? { pointer, edge: getResizeEdge(layer, pointer) }
      : null;
  }

  function resizeAtPointer() {
    const initial = start.current;
    const pointer = borderRef.current
      ?.getParent()
      ?.getRelativePointerPosition();
    if (!initial || !pointer) return null;
    return resizeLayer(
      layer,
      initial.edge,
      {
        x: pointer.x - initial.pointer.x,
        y: pointer.y - initial.pointer.y,
      },
      16 / canvasScale,
    );
  }

  function updateCursor(event: Konva.KonvaEventObject<MouseEvent>) {
    const pointer = event.currentTarget
      .getParent()
      ?.getRelativePointerPosition();
    const canvas = event.currentTarget.getLayer()?.getNativeCanvasElement();
    if (!pointer || !canvas) return;
    const edge = getResizeEdge(layer, pointer);
    canvas.style.cursor =
      edge === "left" || edge === "right" ? "ew-resize" : "ns-resize";
    cursorCanvas.current = canvas;
  }

  return (
    <Rect
      dash={[10 / canvasScale, 7 / canvasScale]}
      draggable
      dragBoundFunc={(position) =>
        borderRef.current?.getAbsolutePosition() ?? position
      }
      height={displayBounds.canvasHeight}
      hitFunc={(context, shape) => {
        // Konva's default hit stroke fills the gaps between dashes.
        context.beginPath();
        context.rect(
          0,
          0,
          displayBounds.canvasWidth,
          displayBounds.canvasHeight,
        );
        context.save();
        context.setLineDash(shape.dash());
        context.strokeShape(shape);
        context.restore();
      }}
      onDragStart={(event) => {
        event.cancelBubble = true;
      }}
      onDragMove={(event) => {
        event.cancelBubble = true;
        onPreview(resizeAtPointer());
      }}
      onDragEnd={(event) => {
        event.cancelBubble = true;
        const bounds = resizeAtPointer();
        start.current = null;
        onPreview(null);
        if (cursorCanvas.current) cursorCanvas.current.style.cursor = "";
        if (
          event.evt.type !== "touchcancel" &&
          bounds &&
          (bounds.canvasWidth !== layer.canvasWidth ||
            bounds.canvasHeight !== layer.canvasHeight)
        ) {
          onCommit(bounds);
        }
      }}
      onMouseDown={startResize}
      onMouseEnter={updateCursor}
      onMouseMove={updateCursor}
      onMouseLeave={() => {
        if (!borderRef.current?.isDragging() && cursorCanvas.current) {
          cursorCanvas.current.style.cursor = "";
        }
      }}
      onTouchStart={startResize}
      ref={borderRef}
      stroke="#60a5fa"
      strokeWidth={2 / canvasScale}
      width={displayBounds.canvasWidth}
      x={displayBounds.x}
      y={displayBounds.y}
    />
  );
}

function readImageSize(file: File) {
  return new Promise<Size>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      reject(new Error("The selected image could not be read."));
      URL.revokeObjectURL(url);
    };
    image.src = url;
  });
}

async function loadExportBitmap(source: string) {
  const response = await fetch(source, { credentials: "same-origin" });
  if (!response.ok) throw new Error("A layer image could not be loaded.");
  return createImageBitmap(await response.blob());
}

function encodePng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The flattened image could not be encoded."));
    }, "image/png");
  });
}

function layersFromResponse(response: DecompositionTaskResponse) {
  return response.layers.map((layer): CanvasLayer => {
    const absolute = layer.boundingBox?.absolute;
    return {
      ...layer,
      visible: true,
      order: layer.zIndex,
      x: absolute?.[0] ?? 0,
      y: absolute?.[1] ?? 0,
      canvasWidth: absolute ? absolute[2] - absolute[0] : (response.width ?? 1),
      canvasHeight: absolute
        ? absolute[3] - absolute[1]
        : (response.height ?? 1),
    };
  });
}

export function PrototypeDecomposer({
  signedIn,
  userId,
}: {
  signedIn: boolean;
  userId: string | null;
}) {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceSize, setSourceSize] = useState<Size | null>(null);
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState<DecompositionModel>(
    defaultDecompositionModel,
  );
  const [maxImages, setMaxImages] = useState(
    String(decompositionImageLimits.default),
  );
  const [textRecognition, setTextRecognition] = useState(false);
  const [canvasView, setCanvasView] = useState<"source" | "layers">("layers");
  const [layers, setLayers] = useState<CanvasLayer[]>([]);
  const [selectedZIndex, setSelectedZIndex] = useState<number | null>(null);
  const [layerPreview, setLayerPreview] = useState<
    (LayerBounds & { zIndex: number }) | null
  >(null);
  const [undoStack, setUndoStack] = useState<CanvasLayer[][]>([]);
  const [redoStack, setRedoStack] = useState<CanvasLayer[][]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const [boardSize, setBoardSize] = useState<Size>({ width: 900, height: 610 });
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState(
    "Open a JPG or PNG, then add an optional prompt.",
  );
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<PricingQuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const stageGroupRef = useRef<Konva.Group>(null);

  const isSeedream55 = model === "pixworks_4_5";
  const imageLimit = Number(maxImages);
  const invalidImageLimit =
    isSeedream55 &&
    (!Number.isInteger(imageLimit) ||
      imageLimit < decompositionImageLimits.min ||
      imageLimit > decompositionImageLimits.max);
  const selectedLayer = layers.find((layer) => layer.zIndex === selectedZIndex);
  const recognizedText = selectedLayer?.recognizedText;
  const panelLayers = useMemo(
    () => [...layers].sort((left, right) => right.order - left.order),
    [layers],
  );
  const renderLayers = useMemo(
    () => [...layers].sort((left, right) => left.order - right.order),
    [layers],
  );
  const background = layers.find((layer) => layer.boundingBox === null);
  const outputSize =
    background && layers.length > 0
      ? { width: background.canvasWidth, height: background.canvasHeight }
      : null;
  const activeSize =
    canvasView === "source" || !outputSize ? sourceSize : outputSize;
  const fitScale = activeSize
    ? Math.min(
        1,
        boardSize.width / activeSize.width,
        boardSize.height / activeSize.height,
      )
    : 1;
  const canvasScale = fitScale * zoom;
  const actualZoomPercentage = Math.round(canvasScale * 100);
  const centeredPosition = activeSize
    ? {
        x: (boardSize.width - activeSize.width * canvasScale) / 2 + pan.x,
        y: (boardSize.height - activeSize.height * canvasScale) / 2 + pan.y,
      }
    : { x: 0, y: 0 };

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/pricing/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(decompositionPricingQuote),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("pricing unavailable");
        setQuote((await response.json()) as PricingQuoteResponse);
      })
      .catch(() => {
        if (!controller.signal.aborted) setQuoteError(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const update = () =>
      setBoardSize({ width: board.clientWidth, height: board.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(board);
    return () => observer.disconnect();
  }, []);

  useEffect(
    () => () => {
      if (sourceUrl?.startsWith("blob:")) URL.revokeObjectURL(sourceUrl);
    },
    [sourceUrl],
  );

  async function handleImage(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setError("Use a JPG or PNG image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("The image must be no larger than 30 MB.");
      return;
    }

    try {
      const size = await readImageSize(file);
      const pixels = size.width * size.height;
      const ratio = size.width / size.height;
      if (
        pixels < MIN_IMAGE_PIXELS ||
        pixels > MAX_IMAGE_PIXELS ||
        ratio < 1 / 16 ||
        ratio > 16
      ) {
        throw new Error(
          "Use an image with 262,144–36,000,000 pixels and an aspect ratio between 1:16 and 16:1.",
        );
      }
      if (sourceUrl?.startsWith("blob:")) URL.revokeObjectURL(sourceUrl);
      setSourceFile(file);
      setSourceUrl(URL.createObjectURL(file));
      setSourceSize(size);
      setLayers([]);
      setSelectedZIndex(null);
      setLayerPreview(null);
      setUndoStack([]);
      setRedoStack([]);
      setCanvasView("layers");
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setStatus("Image ready. Add an optional prompt, then decompose.");
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "The selected image could not be read.",
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function saveSnapshot() {
    setUndoStack((current) => [...current.slice(-29), layers]);
    setRedoStack([]);
  }

  function updateLayers(transform: (current: CanvasLayer[]) => CanvasLayer[]) {
    setUndoStack((current) => [...current.slice(-29), layers]);
    setRedoStack([]);
    setLayers(transform);
  }

  function undo() {
    const previous = undoStack.at(-1);
    if (!previous) return;
    setRedoStack((current) => [...current, layers]);
    setLayers(previous);
    setUndoStack((current) => current.slice(0, -1));
  }

  function redo() {
    const next = redoStack.at(-1);
    if (!next) return;
    setUndoStack((current) => [...current, layers]);
    setLayers(next);
    setRedoStack((current) => current.slice(0, -1));
  }

  function moveSelected(direction: "forward" | "backward") {
    const index = panelLayers.findIndex(
      (layer) => layer.zIndex === selectedZIndex,
    );
    if (index < 0 || panelLayers[index].boundingBox === null) return;
    const swapIndex = direction === "forward" ? index - 1 : index + 1;
    const other = panelLayers[swapIndex];
    if (!other || other.boundingBox === null) return;
    const selected = panelLayers[index];
    updateLayers((current) =>
      current.map((layer) => {
        if (layer.zIndex === selected.zIndex)
          return { ...layer, order: other.order };
        if (layer.zIndex === other.zIndex)
          return { ...layer, order: selected.order };
        return layer;
      }),
    );
  }

  function adjustZoom(actualPercentageDelta: number) {
    const targetPercentage = Math.min(
      100,
      Math.max(10, actualZoomPercentage + actualPercentageDelta),
    );
    setZoom(targetPercentage / 100 / fitScale);
  }

  async function saveFlattenedImage() {
    const exportSize = outputSize ?? sourceSize;
    if (!sourceUrl || !exportSize || saving) return;

    setSaving(true);
    setError(null);
    setStatus("Fusing visible layers…");
    const bitmaps: ImageBitmap[] = [];

    try {
      const canvas = document.createElement("canvas");
      canvas.width = exportSize.width;
      canvas.height = exportSize.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image export is unavailable.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";

      if (renderLayers.length > 0) {
        const visibleLayers = renderLayers.filter((layer) => layer.visible);
        const exportLayers = await Promise.all(
          visibleLayers.map(async (layer) => {
            const bitmap = await loadExportBitmap(layer.imageUrl);
            bitmaps.push(bitmap);
            return { bitmap, layer };
          }),
        );
        for (const { bitmap, layer } of exportLayers) {
          context.drawImage(
            bitmap,
            layer.x,
            layer.y,
            layer.canvasWidth,
            layer.canvasHeight,
          );
        }
      } else {
        const bitmap = await loadExportBitmap(sourceUrl);
        bitmaps.push(bitmap);
        context.drawImage(bitmap, 0, 0, exportSize.width, exportSize.height);
      }

      const blob = await encodePng(canvas);
      const downloadUrl = URL.createObjectURL(blob);
      const sourceName = sourceFile?.name.replace(/\.[^.]+$/, "") || "image";
      const link = document.createElement("a");
      link.download = `${sourceName}-decomposed.png`;
      link.href = downloadUrl;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1_000);
      setStatus(
        `Saved ${exportSize.width} × ${exportSize.height} PNG with visible layers.`,
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "The flattened image could not be saved.",
      );
    } finally {
      for (const bitmap of bitmaps) bitmap.close();
      setSaving(false);
    }
  }

  async function submitDecomposition() {
    if (!sourceFile || submitting || !quote || invalidImageLimit) return;
    if (!signedIn || !userId) {
      void signIn("google", { callbackUrl: "/decomposer" });
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      setStatus("Uploading source image…");
      const uploaded = await upload(
        `inputs/${userId}/${crypto.randomUUID()}-${sourceFile.name}`,
        sourceFile,
        {
          access: "public",
          contentType: sourceFile.type,
          handleUploadUrl: "/api/decomposition-uploads",
          multipart: sourceFile.size > 4 * 1024 * 1024,
        },
      );

      setStatus(
        prompt.trim()
          ? "Applying your prompt and separating the requested elements…"
          : "Separating image elements into editable layers…",
      );
      const response = await fetch("/api/decompositions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: uploaded.url,
          prompt: prompt.trim(),
          idempotencyKey: crypto.randomUUID(),
          productModel: model,
          ...(isSeedream55 && { maxImages: imageLimit, textRecognition }),
        }),
      });
      const body = (await response.json()) as
        DecompositionTaskResponse | { error?: { message?: string } };
      if (!response.ok) {
        throw new Error(
          "error" in body
            ? body.error?.message
            : "The image could not be decomposed.",
        );
      }
      const completed = body as DecompositionTaskResponse;
      if (completed.status !== "succeeded" || completed.layers.length < 2) {
        throw new Error("The decomposition has not completed yet.");
      }
      const nextLayers = layersFromResponse(completed);
      setLayers(nextLayers);
      setLayerPreview(null);
      setSelectedZIndex(
        [...nextLayers]
          .sort((left, right) => right.order - left.order)
          .find((layer) => layer.boundingBox !== null)?.zIndex ?? 0,
      );
      setUndoStack([]);
      setRedoStack([]);
      setCanvasView("layers");
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setStatus(
        `${nextLayers.length} editable layers are ready to reorganize.`,
      );
    } catch (nextError) {
      setStatus("Image ready. Adjust the prompt and try again.");
      setError(
        nextError instanceof Error
          ? nextError.message
          : "The image could not be decomposed.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const buttonLabel = !sourceFile
    ? "Open an image"
    : quoteError
      ? "Pricing unavailable"
      : !quote
        ? "Calculating price…"
        : submitting
          ? "Decomposing…"
          : `Decompose (${quote.finalChargeCredits} credits)`;

  return (
    <main className="simple-page" data-od-id="decomposer-page">
      <div className="page-heading" data-od-id="decomposer-heading">
        <h1>AI Photo Decomposer</h1>
        <p>
          Separate a flat image into editable layers, then reorder, hide, and
          reposition each element to build a new composition. Preview the cost
          before submitting. <Link href="/pricing">See credit pricing</Link>.
        </p>
      </div>

      <div className="canvas-editor-shell decomposer-shell">
        <div className="canvas-topbar">
          <div className="canvas-title">Composition Canvas</div>
          <div className="canvas-actions">
            <div className="decomposer-settings">
              <label>
                Model
                <select
                  disabled={submitting}
                  onChange={(event) =>
                    setModel(event.target.value as DecompositionModel)
                  }
                  value={model}
                >
                  <option value="pixworks_4_pro">Seedream 5.0 Pro</option>
                  <option value="pixworks_4_5">Seedream 5.5</option>
                </select>
              </label>
              {isSeedream55 && (
                <>
                  <label title="Includes the base image and all layers">
                    Max images
                    <input
                      aria-invalid={invalidImageLimit}
                      disabled={submitting}
                      max={decompositionImageLimits.max}
                      min={decompositionImageLimits.min}
                      onChange={(event) => setMaxImages(event.target.value)}
                      step={1}
                      type="number"
                      value={maxImages}
                    />
                  </label>
                  <label>
                    <input
                      checked={textRecognition}
                      disabled={submitting}
                      onChange={(event) =>
                        setTextRecognition(event.target.checked)
                      }
                      type="checkbox"
                    />
                    Text recognition
                  </label>
                </>
              )}
            </div>
            <div
              aria-label="Canvas view"
              className="result-segmented"
              role="tablist"
            >
              {(["source", "layers"] as const).map((view) => (
                <button
                  aria-selected={canvasView === view}
                  className={`segment-option ${canvasView === view ? "active" : ""}`}
                  disabled={!sourceUrl}
                  key={view}
                  onClick={() => {
                    setCanvasView(view);
                    setPan({ x: 0, y: 0 });
                  }}
                  role="tab"
                  type="button"
                >
                  {view === "source" ? "Source" : "Layers"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="decomposer-workspace">
          <div
            className={`canvas-board decomposer-canvas-board ${panMode ? "pan-active" : ""}`}
            ref={boardRef}
          >
            <div aria-label="Canvas tools" className="tool-rail">
              <button
                aria-label="Open image"
                className="tool-button"
                onClick={() => fileInputRef.current?.click()}
                title="Open image"
                type="button"
              >
                <ImagePlus aria-hidden="true" />
              </button>
              <button
                aria-label="Pan canvas or move selected layer"
                aria-pressed={panMode}
                className={`tool-button ${panMode ? "active" : ""}`}
                disabled={!sourceUrl}
                onClick={() => setPanMode((active) => !active)}
                title="Pan canvas or move selected layer"
                type="button"
              >
                <Hand aria-hidden="true" />
              </button>
              <button
                aria-label="Save flattened image"
                className="tool-button"
                disabled={!sourceUrl || saving}
                onClick={() => void saveFlattenedImage()}
                title="Save visible layers as PNG"
                type="button"
              >
                <Save aria-hidden="true" />
              </button>
              <span className="tool-gap" />
              <button
                aria-label="Undo"
                className="tool-button"
                disabled={undoStack.length === 0}
                onClick={undo}
                title="Undo"
                type="button"
              >
                <Undo2 aria-hidden="true" />
              </button>
              <button
                aria-label="Redo"
                className="tool-button"
                disabled={redoStack.length === 0}
                onClick={redo}
                title="Redo"
                type="button"
              >
                <Redo2 aria-hidden="true" />
              </button>
            </div>

            <input
              accept="image/jpeg,image/png"
              hidden
              onChange={(event) => void handleImage(event.target.files?.[0])}
              ref={fileInputRef}
              type="file"
            />

            {sourceUrl && activeSize ? (
              <Stage height={boardSize.height} width={boardSize.width}>
                <Layer>
                  <Group
                    draggable={panMode}
                    onDragEnd={(event) => {
                      setPan({
                        x:
                          event.currentTarget.x() -
                          (boardSize.width - activeSize.width * canvasScale) /
                            2,
                        y:
                          event.currentTarget.y() -
                          (boardSize.height - activeSize.height * canvasScale) /
                            2,
                      });
                    }}
                    ref={stageGroupRef}
                    scaleX={canvasScale}
                    scaleY={canvasScale}
                    x={centeredPosition.x}
                    y={centeredPosition.y}
                  >
                    <Rect
                      fill="rgba(0, 0, 0, 0.001)"
                      height={activeSize.height}
                      listening={panMode}
                      width={activeSize.width}
                      x={0}
                      y={0}
                    />
                    {canvasView === "source" || layers.length === 0 ? (
                      <SourceCanvasImage
                        source={sourceUrl}
                        size={sourceSize!}
                      />
                    ) : (
                      renderLayers.map((layer) => (
                        <DecomposedCanvasImage
                          key={layer.zIndex}
                          layer={
                            layerPreview?.zIndex === layer.zIndex
                              ? { ...layer, ...layerPreview }
                              : layer
                          }
                          panMode={panMode}
                          onDragEnd={(position) => {
                            setLayerPreview(null);
                            setLayers((current) =>
                              current.map((item) =>
                                item.zIndex === layer.zIndex
                                  ? { ...item, ...position }
                                  : item,
                              ),
                            );
                          }}
                          onDragMove={(position) =>
                            setLayerPreview({
                              ...position,
                              canvasWidth: layer.canvasWidth,
                              canvasHeight: layer.canvasHeight,
                              zIndex: layer.zIndex,
                            })
                          }
                          onDragStart={saveSnapshot}
                          onSelect={() => setSelectedZIndex(layer.zIndex)}
                          selected={selectedZIndex === layer.zIndex}
                        />
                      ))
                    )}
                    {canvasView === "layers" &&
                      selectedLayer?.visible &&
                      selectedLayer.boundingBox && (
                        <LayerResizeArea
                          canvasScale={canvasScale}
                          displayBounds={
                            layerPreview?.zIndex === selectedLayer.zIndex
                              ? layerPreview
                              : selectedLayer
                          }
                          key={`resize-${selectedLayer.zIndex}`}
                          layer={selectedLayer}
                          onCommit={(bounds) =>
                            updateLayers((current) =>
                              current.map((item) =>
                                item.zIndex === selectedLayer.zIndex
                                  ? { ...item, ...bounds }
                                  : item,
                              ),
                            )
                          }
                          onPreview={(bounds) =>
                            setLayerPreview(
                              bounds && {
                                ...bounds,
                                zIndex: selectedLayer.zIndex,
                              },
                            )
                          }
                        />
                      )}
                  </Group>
                </Layer>
              </Stage>
            ) : (
              <button
                className="decomposer-empty-canvas"
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                <ImagePlus aria-hidden="true" />
                <strong>Open an image to begin</strong>
                <span>JPG or PNG · up to 30 MB</span>
              </button>
            )}

            <div className="zoom-control">
              <button
                aria-label="Zoom in"
                disabled={!sourceUrl || actualZoomPercentage >= 100}
                onClick={() => adjustZoom(10)}
                type="button"
              >
                +
              </button>
              <span aria-label="Actual image scale" aria-live="polite">
                {actualZoomPercentage}%
              </span>
              <button
                aria-label="Zoom out"
                disabled={!sourceUrl || actualZoomPercentage <= 10}
                onClick={() => adjustZoom(-10)}
                type="button"
              >
                −
              </button>
            </div>
          </div>

          <aside className="layers-panel">
            <div className="layers-header">
              <div>
                <h2>Layers</h2>
                <p>Drag the dotted outline to resize the selected layer.</p>
              </div>
              <span className="layer-count">{layers.length} layers</span>
            </div>
            {recognizedText && (
              <label className="layer-recognized-text">
                Recognized text
                <textarea readOnly rows={3} value={recognizedText} />
              </label>
            )}
            {panelLayers.length > 0 ? (
              <div className="layer-list">
                {panelLayers.map((layer) => (
                  <article
                    className={`layer-item ${selectedZIndex === layer.zIndex ? "active" : ""} ${!layer.visible ? "is-hidden" : ""}`}
                    key={layer.zIndex}
                    onClick={() => setSelectedZIndex(layer.zIndex)}
                    tabIndex={0}
                  >
                    <span className="layer-grip" aria-hidden="true">
                      <GripVertical />
                    </span>
                    <span className="layer-thumb">
                      <img alt="" src={layer.imageUrl} />
                    </span>
                    <span className="layer-copy">
                      <strong>{layer.name ?? "Background"}</strong>
                      <span>
                        {layer.recognizedText ??
                          layer.description ??
                          "Base layer"}
                      </span>
                    </span>
                    <button
                      aria-label={`${layer.visible ? "Hide" : "Show"} ${layer.name ?? "Background"} layer`}
                      aria-pressed={!layer.visible}
                      className="visibility-button"
                      onClick={(event) => {
                        event.stopPropagation();
                        updateLayers((current) =>
                          current.map((item) =>
                            item.zIndex === layer.zIndex
                              ? { ...item, visible: !item.visible }
                              : item,
                          ),
                        );
                      }}
                      type="button"
                    >
                      {layer.visible ? (
                        <Eye aria-hidden="true" />
                      ) : (
                        <EyeOff aria-hidden="true" />
                      )}
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="layers-empty-state">
                Decomposed layers will appear here.
              </div>
            )}
            <div className="layers-actions">
              <button
                className="layer-action"
                disabled={selectedZIndex === null || selectedZIndex === 0}
                onClick={() => moveSelected("forward")}
                type="button"
              >
                Move forward
              </button>
              <button
                className="layer-action"
                disabled={selectedZIndex === null || selectedZIndex === 0}
                onClick={() => moveSelected("backward")}
                type="button"
              >
                Move backward
              </button>
            </div>
          </aside>
        </div>

        <div className="edit-command-panel decompose-panel">
          <div className="editor-control-block decompose-prompt-block">
            <label className="control-label" htmlFor="decompose-prompt">
              Prompt
            </label>
            <textarea
              className="prompt-textarea command-prompt decompose-prompt"
              id="decompose-prompt"
              maxLength={1000}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe how to separate the image, such as 'isolate the product, headline, foreground props, and background into individual layers'."
              value={prompt}
            />
            <div className="decompose-prompt-meta">
              <span className="character-count">{prompt.length}/1000</span>
            </div>
            <div className="decompose-action">
              <span
                aria-live="polite"
                className={`decompose-note ${error ? "editor-submit-error" : ""}`}
                role={error ? "alert" : undefined}
              >
                {error ?? status}
              </span>
              <button
                className="generate-button decompose-button"
                disabled={
                  !sourceFile || !quote || submitting || invalidImageLimit
                }
                onClick={() => void submitDecomposition()}
                type="button"
              >
                {buttonLabel}
              </button>
            </div>
          </div>
        </div>
      </div>

      <section className="simple-card workflow-card recent-tasks-panel">
        <div className="workflow-heading">
          <h2>Recompose a bird-and-flowers illustration</h2>
          <p>
            To try this example,{" "}
            <a href="/images/decomposer-bird-source.jpg" download>
              download the source image
            </a>{" "}
            and open it in the canvas.
          </p>
        </div>
        <div className="workflow-grid">
          {[
            {
              file: "decomposer-bird-source.jpg",
              title: "Start with a flat image",
              alt: "A rainbow-colored bird among coral and yellow flowers and dark green leaves",
              caption: "The bird, flowers, and foliage start as a single image.",
            },
            {
              file: "decomposer-bird-layers.webp",
              title: "Separate the elements",
              alt: "The bird and three flowers spaced across the leafy background",
              caption:
                "Suggested prompt: “Separate the bird, each flower, and the foreground leaves into individual layers.”",
            },
            {
              file: "decomposer-bird-recomposed.webp",
              title: "Resize and rearrange the layers",
              alt: "An enlarged bird on the left with flowers rearranged around it",
              caption:
                "Enlarge the bird and move the flowers to build a new composition.",
            },
          ].map((step) => (
            <figure className="workflow-step" key={step.file}>
              <NextImage
                src={`/images/${step.file}`}
                width={768}
                height={576}
                sizes="(max-width: 760px) 90vw, 360px"
                alt={step.alt}
              />
              <figcaption>
                <h3>{step.title}</h3>
                <p>{step.caption}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </main>
  );
}
