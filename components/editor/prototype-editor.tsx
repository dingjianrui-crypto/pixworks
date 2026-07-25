"use client";

/* eslint-disable @next/next/no-img-element */

import {
  Brush,
  Hand,
  ImagePlus,
  Redo2,
  Undo2,
} from "lucide-react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import {
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
  type SyntheticEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import type { PricingQuoteResponse } from "@/lib/pricing/contracts";

type EditorTool = "pan" | "brush" | "point" | "box";
type Point = { x: number; y: number };
type Size = { width: number; height: number };
type BrushAnnotation = {
  kind: "brush";
  color: string;
  opacity: number;
  points: Point[];
};
type PointAnnotation = {
  kind: "point";
  number: number;
  point: Point;
};
type BoxAnnotation = {
  kind: "box";
  color: string;
  opacity: number;
  start: Point;
  end: Point;
};
type Annotation = BrushAnnotation | PointAnnotation | BoxAnnotation;
type DrawingAnnotation = BrushAnnotation | BoxAnnotation;
type PanInteraction = {
  pointerId: number;
  startClient: Point;
  startPan: Point;
};

const CANVAS_SIZE = 1000;
const BRUSH_WIDTH = 12;
const brushColors = [
  { value: "#f87171", className: "red", label: "Red" },
  { value: "#fb923c", className: "orange", label: "Orange" },
  { value: "#facc15", className: "yellow", label: "Yellow" },
  { value: "#60a5fa", className: "", label: "Pixworks blue" },
  { value: "#2dd4bf", className: "teal", label: "Teal" },
  { value: "#3b82f6", className: "blue", label: "Blue" },
  { value: "#818cf8", className: "violet", label: "Violet" },
  { value: "#d946ef", className: "pink", label: "Pink" },
  { value: "#f8fafc", className: "white", label: "White" },
] as const;

function pointFromEvent(
  event: ReactPointerEvent<HTMLDivElement>,
): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * CANVAS_SIZE,
    y: ((event.clientY - bounds.top) / bounds.height) * CANVAS_SIZE,
  };
}

function drawStroke(
  context: CanvasRenderingContext2D,
  stroke: BrushAnnotation,
) {
  if (stroke.points.length === 0) return;

  context.save();
  context.globalAlpha = stroke.opacity;
  context.strokeStyle = stroke.color;
  context.fillStyle = stroke.color;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = BRUSH_WIDTH;

  if (stroke.points.length === 1) {
    context.beginPath();
    context.arc(
      stroke.points[0].x,
      stroke.points[0].y,
      BRUSH_WIDTH / 2,
      0,
      Math.PI * 2,
    );
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(stroke.points[0].x, stroke.points[0].y);
    stroke.points.slice(1).forEach((point) => {
      context.lineTo(point.x, point.y);
    });
    context.stroke();
  }

  context.restore();
}

function drawPointAnnotation(
  context: CanvasRenderingContext2D,
  annotation: PointAnnotation,
) {
  const { point } = annotation;
  const tag = {
    x: Math.min(CANVAS_SIZE - 34, Math.max(34, point.x + 68)),
    y: Math.min(CANVAS_SIZE - 34, Math.max(34, point.y - 68)),
  };

  context.save();
  context.strokeStyle = "#2563eb";
  context.fillStyle = "#2563eb";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(point.x, point.y);
  context.lineTo(tag.x, tag.y);
  context.stroke();

  context.beginPath();
  context.arc(point.x, point.y, 7, 0, Math.PI * 2);
  context.fill();

  context.beginPath();
  context.arc(tag.x, tag.y, 28, 0, Math.PI * 2);
  context.fillStyle = "#ffffff";
  context.fill();
  context.stroke();

  context.fillStyle = "#1d4ed8";
  context.font = "800 30px Inter, system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(annotation.number), tag.x, tag.y + 1);
  context.restore();
}

function drawBoxAnnotation(
  context: CanvasRenderingContext2D,
  annotation: BoxAnnotation,
) {
  const x = Math.min(annotation.start.x, annotation.end.x);
  const y = Math.min(annotation.start.y, annotation.end.y);
  const width = Math.abs(annotation.end.x - annotation.start.x);
  const height = Math.abs(annotation.end.y - annotation.start.y);

  context.save();
  context.globalAlpha = Math.max(0.55, annotation.opacity);
  context.strokeStyle = annotation.color;
  context.lineWidth = 4;
  context.setLineDash([14, 10]);
  context.strokeRect(x, y, width, height);
  context.restore();
}

function drawAnnotation(
  context: CanvasRenderingContext2D,
  annotation: Annotation,
) {
  if (annotation.kind === "brush") {
    drawStroke(context, annotation);
  } else if (annotation.kind === "point") {
    drawPointAnnotation(context, annotation);
  } else {
    drawBoxAnnotation(context, annotation);
  }
}

function fitImageWithinBoard(
  board: HTMLDivElement | null,
  width: number,
  height: number,
): Size {
  if (!board) {
    const scale = Math.min(1, 760 / width, 570 / height);
    return { width: width * scale, height: height * scale };
  }

  const styles = window.getComputedStyle(board);
  const horizontalPadding =
    Number.parseFloat(styles.paddingLeft) +
    Number.parseFloat(styles.paddingRight);
  const verticalPadding =
    Number.parseFloat(styles.paddingTop) +
    Number.parseFloat(styles.paddingBottom);
  const availableWidth = Math.min(
    760,
    Math.max(1, board.clientWidth - horizontalPadding),
  );
  const availableHeight = Math.min(
    570,
    Math.max(1, board.clientHeight - verticalPadding),
  );
  const scale = Math.min(
    1,
    availableWidth / width,
    availableHeight / height,
  );

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function PrototypeEditor({ signedIn }: { signedIn: boolean }) {
  const [activeTool, setActiveTool] = useState<EditorTool>("pan");
  const [canvasView, setCanvasView] = useState<"original" | "generated">(
    "generated",
  );
  const [imageSource, setImageSource] = useState<string | null>(null);
  const [instruction, setInstruction] = useState("");
  const [ratio, setRatio] = useState("1:1");
  const [resolution, setResolution] = useState<"1K" | "2K">("1K");
  const [brushColor, setBrushColor] = useState("#60a5fa");
  const [brushOpacity, setBrushOpacity] = useState(65);
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [naturalImageSize, setNaturalImageSize] = useState<Size | null>(null);
  const [displayImageSize, setDisplayImageSize] = useState<Size>({
    width: 760,
    height: 570,
  });
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [redoAnnotations, setRedoAnnotations] = useState<Annotation[]>([]);
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [quoteResult, setQuoteResult] = useState<{
    key: string;
    quote: PricingQuoteResponse | null;
    error: string | null;
  } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const drawingAnnotationRef = useRef<DrawingAnnotation | null>(null);
  const panInteractionRef = useRef<PanInteraction | null>(null);
  const nextPointNumberRef = useRef(1);
  const quoteKey = `editor:${resolution.toLowerCase()}`;
  const activeQuote =
    quoteResult?.key === quoteKey ? quoteResult.quote : null;
  const quoteError =
    quoteResult?.key === quoteKey ? quoteResult.error : null;
  const quoteLoading = quoteResult?.key !== quoteKey;

  function renderAnnotations(
    nextAnnotations: Annotation[],
    preview?: Annotation,
  ) {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    nextAnnotations.forEach((annotation) =>
      drawAnnotation(context, annotation),
    );
    if (preview) drawAnnotation(context, preview);
  }

  useEffect(() => {
    const controller = new AbortController();

    void fetch("/api/pricing/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productModel: "pixworks_4_pro",
        operation: "editor",
        resolution: resolution.toLowerCase(),
        inputCount: 1,
      }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = (await response.json()) as
          | PricingQuoteResponse
          | { error?: { message?: string } };
        if (!response.ok) {
          throw new Error(
            "error" in body
              ? body.error?.message
              : "Pricing is temporarily unavailable.",
          );
        }
        setQuoteResult({
          key: quoteKey,
          quote: body as PricingQuoteResponse,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setQuoteResult({
          key: quoteKey,
          quote: null,
          error:
            error instanceof Error
              ? error.message
              : "Pricing is temporarily unavailable.",
        });
      });

    return () => controller.abort();
  }, [quoteKey, resolution]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board || !naturalImageSize) return;

    const resizeObserver = new ResizeObserver(() => {
      setDisplayImageSize(
        fitImageWithinBoard(
          board,
          naturalImageSize.width,
          naturalImageSize.height,
        ),
      );
    });
    resizeObserver.observe(board);

    return () => resizeObserver.disconnect();
  }, [naturalImageSize]);

  function handlePointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    event.preventDefault();
    if (!imageSource) return;

    if (activeTool === "pan") {
      event.currentTarget.setPointerCapture(event.pointerId);
      panInteractionRef.current = {
        pointerId: event.pointerId,
        startClient: { x: event.clientX, y: event.clientY },
        startPan: pan,
      };
      setIsPanning(true);
      return;
    }

    if (canvasView === "original") return;

    const point = pointFromEvent(event);

    if (activeTool === "point") {
      const marker: PointAnnotation = {
        kind: "point",
        number: nextPointNumberRef.current,
        point,
      };
      nextPointNumberRef.current += 1;
      setAnnotations((current) => {
        const next = [...current, marker];
        renderAnnotations(next);
        return next;
      });
      setRedoAnnotations([]);
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);

    if (activeTool === "box") {
      const box: BoxAnnotation = {
        kind: "box",
        color: brushColor,
        opacity: brushOpacity / 100,
        start: point,
        end: point,
      };
      drawingAnnotationRef.current = box;
      renderAnnotations(annotations, box);
      return;
    }

    const stroke: BrushAnnotation = {
      kind: "brush",
      color: brushColor,
      opacity: brushOpacity / 100,
      points: [point],
    };
    drawingAnnotationRef.current = stroke;
    const context = canvasRef.current?.getContext("2d");
    if (context) drawStroke(context, stroke);
  }

  function handlePointerMove(
    event: ReactPointerEvent<HTMLDivElement>,
  ) {
    const panInteraction = panInteractionRef.current;
    if (
      activeTool === "pan" &&
      panInteraction?.pointerId === event.pointerId
    ) {
      event.preventDefault();
      setPan({
        x:
          panInteraction.startPan.x +
          event.clientX -
          panInteraction.startClient.x,
        y:
          panInteraction.startPan.y +
          event.clientY -
          panInteraction.startClient.y,
      });
      return;
    }

    const drawing = drawingAnnotationRef.current;
    if (!drawing) return;
    event.preventDefault();
    const nextPoint = pointFromEvent(event);

    if (drawing.kind === "box") {
      drawing.end = nextPoint;
      renderAnnotations(annotations, drawing);
      return;
    }

    const previousPoint = drawing.points.at(-1);
    drawing.points.push(nextPoint);
    const context = canvasRef.current?.getContext("2d");
    if (!context || !previousPoint) return;
    drawStroke(context, {
      ...drawing,
      points: [previousPoint, nextPoint],
    });
  }

  function finishInteraction(event: ReactPointerEvent<HTMLDivElement>) {
    if (panInteractionRef.current?.pointerId === event.pointerId) {
      panInteractionRef.current = null;
      setIsPanning(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }

    const drawing = drawingAnnotationRef.current;
    if (!drawing) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    drawingAnnotationRef.current = null;

    if (
      drawing.kind === "box" &&
      (Math.abs(drawing.end.x - drawing.start.x) < 4 ||
        Math.abs(drawing.end.y - drawing.start.y) < 4)
    ) {
      renderAnnotations(annotations);
      return;
    }

    setAnnotations((current) => {
      const next = [...current, drawing];
      renderAnnotations(next);
      return next;
    });
    setRedoAnnotations([]);
  }

  function undo() {
    const removed = annotations.at(-1);
    if (!removed) return;
    const next = annotations.slice(0, -1);
    setAnnotations(next);
    setRedoAnnotations((current) => [...current, removed]);
    renderAnnotations(next);
  }

  function redo() {
    const restored = redoAnnotations.at(-1);
    if (!restored) return;
    const next = [...annotations, restored];
    setAnnotations(next);
    setRedoAnnotations(redoAnnotations.slice(0, -1));
    renderAnnotations(next);
  }

  function handleImage(file: File | undefined) {
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 24 * 1024 * 1024
    ) {
      return;
    }

    if (imageSource?.startsWith("blob:")) URL.revokeObjectURL(imageSource);
    setImageSource(URL.createObjectURL(file));
    setNaturalImageSize(null);
    setAnnotations([]);
    setRedoAnnotations([]);
    nextPointNumberRef.current = 1;
    setPan({ x: 0, y: 0 });
    setZoom(100);
    renderAnnotations([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleImageLoad(event: SyntheticEvent<HTMLImageElement>) {
    const image = event.currentTarget;
    const nextNaturalSize = {
      width: image.naturalWidth,
      height: image.naturalHeight,
    };
    setNaturalImageSize(nextNaturalSize);
    setDisplayImageSize(
      fitImageWithinBoard(
        boardRef.current,
        nextNaturalSize.width,
        nextNaturalSize.height,
      ),
    );
  }

  function submitEdit() {
    if (!instruction.trim() || !activeQuote) return;
    if (!signedIn) {
      void signIn("google", { callbackUrl: "/editor" });
      return;
    }

    setSubmitStatus("Editor submission is coming next");
    window.setTimeout(() => setSubmitStatus(null), 1400);
  }

  const generateLabel = !instruction.trim()
    ? "Add an instruction"
    : quoteLoading
      ? "Calculating price..."
      : activeQuote
        ? `Generate (${activeQuote.finalChargeCredits} credits)`
        : "Pricing unavailable";

  return (
    <main className="simple-page" data-od-id="workspace-page">
      <div className="page-heading">
        <h1>AI Photo Editor</h1>
        <p>
          Edit, retouch, replace backgrounds, and refine uploaded images with
          Pixworks AI&apos;s focused prompt-based editor.
        </p>
      </div>

      <div
        className="canvas-editor-shell"
        data-od-id="reference-canvas-editor"
      >
        <div className="canvas-topbar" data-od-id="editor-topbar">
          <div className="canvas-title">Canvas</div>
          <div className="canvas-actions">
            <div
              aria-label="Canvas result view"
              className="result-segmented"
              role="tablist"
            >
              {(["original", "generated"] as const).map((view) => (
                <button
                  aria-selected={canvasView === view}
                  className={`segment-option ${
                    canvasView === view ? "active" : ""
                  }`}
                  key={view}
                  onClick={() => setCanvasView(view)}
                  role="tab"
                  type="button"
                >
                  {view === "original" ? "Original" : "Generated"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className="canvas-board"
          data-od-id="editor-canvas-board"
          ref={boardRef}
        >
          <div aria-label="Editor tools" className="tool-rail">
            <button
              aria-label="Open image"
              className="tool-button"
              data-od-id="open-image-tool"
              onClick={() => fileInputRef.current?.click()}
              title="Open image"
              type="button"
            >
              <ImagePlus aria-hidden="true" />
            </button>
            <button
              aria-label="Pan and move image"
              className={`tool-button ${activeTool === "pan" ? "active" : ""}`}
              onClick={() => setActiveTool("pan")}
              title="Pan and move image"
              type="button"
            >
              <Hand aria-hidden="true" />
            </button>
            <button
              aria-label="Brush"
              className={`tool-button ${
                activeTool === "brush" ? "active" : ""
              }`}
              data-od-id="brush-tool"
              onClick={() => {
                setActiveTool("brush");
                setCanvasView("generated");
              }}
              title="Brush"
              type="button"
            >
              <Brush aria-hidden="true" />
            </button>
            <button
              aria-label="Point selection"
              className={`tool-button ${
                activeTool === "point" ? "active" : ""
              }`}
              onClick={() => {
                setActiveTool("point");
                setCanvasView("generated");
              }}
              title="Point selection"
              type="button"
            >
              ◎
            </button>
            <button
              aria-label="Box selection"
              className={`tool-button ${activeTool === "box" ? "active" : ""}`}
              onClick={() => {
                setActiveTool("box");
                setCanvasView("generated");
              }}
              title="Box selection"
              type="button"
            >
              □
            </button>
            <span className="tool-gap" />
            <button
              aria-label="Undo"
              className="tool-button"
              disabled={annotations.length === 0}
              onClick={undo}
              title="Undo"
              type="button"
            >
              <Undo2 aria-hidden="true" />
            </button>
            <button
              aria-label="Redo"
              className="tool-button"
              disabled={redoAnnotations.length === 0}
              onClick={redo}
              title="Redo"
              type="button"
            >
              <Redo2 aria-hidden="true" />
            </button>
          </div>

          <div
            className="mark-popover"
            data-od-id="mark-settings-panel"
          >
            <div className="swatch-row">
              {brushColors.map((color) => (
                <button
                  aria-label={`Use ${color.label} brush`}
                  className={`swatch ${color.className} ${
                    brushColor === color.value ? "active" : ""
                  }`}
                  key={color.value}
                  onClick={() => {
                    setBrushColor(color.value);
                    setActiveTool("brush");
                    setCanvasView("generated");
                  }}
                  type="button"
                />
              ))}
            </div>
            <div className="opacity-row">
              <span>Opacity</span>
              <span
                className="range-track"
                style={
                  {
                    "--opacity-position": `${brushOpacity}%`,
                  } as CSSProperties
                }
              >
                <span className="range-fill" />
                <span className="range-thumb" />
                <input
                  aria-label="Brush opacity"
                  className="opacity-input"
                  max="100"
                  min="10"
                  onChange={(event) => {
                    setBrushOpacity(Number(event.target.value));
                    setActiveTool("brush");
                    setCanvasView("generated");
                  }}
                  type="range"
                  value={brushOpacity}
                />
              </span>
              <strong>{brushOpacity}%</strong>
            </div>
          </div>

          <input
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(event) => handleImage(event.target.files?.[0])}
            ref={fileInputRef}
            type="file"
          />

          <div
            className={`canvas-stage ${activeTool}-active ${
              isPanning ? "is-panning" : ""
            }`}
            data-od-id="editable-image-stage"
            onPointerCancel={finishInteraction}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishInteraction}
            style={
              {
                "--canvas-pan-x": `${pan.x}px`,
                "--canvas-pan-y": `${pan.y}px`,
                "--canvas-zoom": zoom / 100,
                height: `${displayImageSize.height}px`,
                width: `${displayImageSize.width}px`,
              } as CSSProperties
            }
          >
            {imageSource && (
              <img
                alt="Pixworks AI editable preview"
                draggable={false}
                onLoad={handleImageLoad}
                src={imageSource}
              />
            )}
            <canvas
              aria-label="Canvas annotation layer"
              className={`brush-canvas ${
                canvasView === "original" ? "hidden" : ""
              }`}
              height={CANVAS_SIZE}
              ref={canvasRef}
              width={CANVAS_SIZE}
            />
          </div>

          <div className="zoom-control" data-od-id="zoom-controls">
            <button
              aria-label="Zoom in"
              onClick={() => setZoom((current) => Math.min(150, current + 10))}
              type="button"
            >
              +
            </button>
            <span>{zoom}%</span>
            <button
              aria-label="Zoom out"
              onClick={() => setZoom((current) => Math.max(70, current - 10))}
              type="button"
            >
              −
            </button>
          </div>
        </div>

        <div
          className="edit-command-panel"
          data-od-id="editor-command-panel"
        >
          <div
            className="editor-control-block"
            data-od-id="editor-instruction-block"
          >
            <label className="control-label" htmlFor="editor-prompt">
              Instruction
            </label>
            <textarea
              className="prompt-textarea command-prompt"
              id="editor-prompt"
              maxLength={1000}
              onChange={(event) => setInstruction(event.target.value)}
              placeholder="Describe the precise edit, such as 'replace the marked background with a soft blue studio setup'."
              value={instruction}
            />
            <div
              className="ratio-row instruction-ratio-row"
              data-od-id="editor-ratio-resolution-row"
            >
              <div
                className="option-group"
                data-choice="ratio"
                data-od-id="editor-ratio-row"
              >
                {["1:1", "4:3", "3:4", "16:9", "9:16"].map((option) => (
                  <button
                    className={`ratio-option ${
                      ratio === option ? "active" : ""
                    }`}
                    key={option}
                    onClick={() => setRatio(option)}
                    type="button"
                  >
                    {option}
                  </button>
                ))}
              </div>
              <span aria-hidden="true" className="option-separator">
                |
              </span>
              <div
                className="option-group"
                data-choice="resolution"
                data-od-id="editor-resolution-row"
              >
                {(["1K", "2K"] as const).map((option) => (
                  <button
                    className={`ratio-option ${
                      resolution === option ? "active" : ""
                    }`}
                    key={option}
                    onClick={() => setResolution(option)}
                    type="button"
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="command-footer">
            <span className="character-count">
              {instruction.length}/1000
            </span>
            <span className="credit-note">
              {quoteError
                ? "Pricing unavailable"
                : "Pre-charged · refunded if failed"}
            </span>
            <button
              className="generate-button command-generate"
              data-od-id="generate-button"
              disabled={
                !instruction.trim() || quoteLoading || !activeQuote
              }
              onClick={submitEdit}
              type="button"
            >
              {submitStatus ?? generateLabel}
            </button>
          </div>

          <span className="model-title editor-model-name">
            Pixworks AI 4.0 Pro
          </span>
          <span className="model-desc editor-model-desc">
            Precise editing with source-image guidance.
          </span>
        </div>
      </div>

      <section
        className="simple-card recent-tasks-panel"
        data-od-id="recent-tasks-section"
      >
        <div className="history-section">
          <div className="history-header">
            <div className="history-title">Recent Tasks</div>
            <Link className="view-all-link" href="/tasks">
              View All -&gt;
            </Link>
          </div>
          <div className="history-list">
            {signedIn ? (
              <div className="empty-state recent-tasks-empty">
                <div>
                  <strong>No recent tasks yet.</strong>
                  <span>Your edited images will appear here.</span>
                </div>
              </div>
            ) : (
              <div className="empty-state recent-tasks-empty">
                <div>
                  <strong>Sign in to view your recent creations.</strong>
                  <button
                    className="primary-button"
                    onClick={() =>
                      void signIn("google", { callbackUrl: "/editor" })
                    }
                    type="button"
                  >
                    Log in
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
