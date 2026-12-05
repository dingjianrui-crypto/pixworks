"use client";

/* eslint-disable @next/next/no-img-element */

import { upload } from "@vercel/blob/client";
import { CircleArrowDown } from "lucide-react";
import { signIn } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, useEffect, useRef, useState } from "react";

import {
  ImageLightbox,
  type ImageLightboxData,
} from "@/components/tasks/image-lightbox";
import type { GenerationTaskResponse } from "@/lib/generation/contracts";
import type { PricingQuoteResponse } from "@/lib/pricing/contracts";

type Model = "Pixworks AI 4.0" | "Pixworks AI 4.0 Pro";

const modelDescriptions: Record<Model, string> = {
  "Pixworks AI 4.0": "Balanced generator for everyday image creation.",
  "Pixworks AI 4.0 Pro":
    "Sharper detail for product, portrait, and campaign visuals.",
};

const modelConfiguration: Record<
  Model,
  {
    id: "pixworks_4" | "pixworks_4_pro";
    resolutions: readonly string[];
    maxImages: number;
  }
> = {
  "Pixworks AI 4.0": {
    id: "pixworks_4",
    resolutions: ["2K", "3K", "4K"],
    maxImages: 14,
  },
  "Pixworks AI 4.0 Pro": {
    id: "pixworks_4_pro",
    resolutions: ["1K", "2K"],
    maxImages: 10,
  },
};

const examples = [
  {
    label: "Product photo",
    prompt:
      "A professional product photo of [product] on [surface/background], with [lighting] and a clean commercial look.",
  },
  {
    label: "Portrait lighting",
    prompt:
      "A portrait of [person/subject] with [lighting style], [background], and a natural professional look.",
  },
  {
    label: "Social ad scene",
    prompt:
      "A social media ad featuring [product/subject] in [scene], with [mood/style] and an eye-catching composition.",
  },
  {
    label: "Style variation",
    prompt:
      "Create a [style] variation of [subject/image], keeping [elements to preserve] consistent.",
  },
  {
    label: "Campaign background",
    prompt:
      "Place [product/subject] in a [campaign setting] with [lighting/mood], keeping the subject unchanged.",
  },
];

const ratios = [
  ["Default", "ratio-default"],
  ["1:1", "ratio-1-1"],
  ["4:3", "ratio-4-3"],
  ["3:4", "ratio-3-4"],
  ["3:2", "ratio-3-2"],
  ["2:3", "ratio-2-3"],
  ["9:16", "ratio-9-16"],
  ["16:9", "ratio-16-9"],
  ["21:9", "ratio-21-9"],
] as const;

const recentImages = [
  {
    src: "/images/scene-1.jpg",
    alt: "Tower Bridge before and after a sunset lighting change",
    prompt:
      "Show Tower Bridge in beautiful weather, with the sun setting behind the bridge.",
    odId: "recent-slide-scene-1",
  },
  {
    src: "/images/scene-2.jpg",
    alt: "Two views of a narrow street before and after removing pedestrians",
    prompt:
      "Remove the people from the image and show the street without any people.",
    odId: "recent-slide-scene-2",
  },
  {
    src: "/images/scene-3.jpg",
    alt: "Studio portrait and a fashion cover with the subject in a black dress",
    prompt:
      "Transform the provided image into a sophisticated high-fashion magazine cover with a sleek black dress.",
    odId: "recent-slide-scene-3",
  },
];

const features = [
  {
    title: "Change an outfit using a character reference",
    description:
      "Compare the black and red dresses. The subject keeps the same pose against the studio backdrop.",
    base: "/images/feature-1-base.jpg",
    result: "/images/feature-1-final.jpg",
    baseAlt: "Studio portrait of a woman wearing a black dress",
    resultAlt: "Same pose with a red dress and red shoes",
    label: "Compare original and generated character image",
    odId: "feature-compare-consistency",
  },
  {
    title: "Relight a perfume product photo",
    description: (
      <>
        The bottle stays centered on the stone as flowers and warm reflections
        fill the scene. To change the setting in your own shot,{" "}
        <Link href="/editor">edit the background of a product photo</Link>.
      </>
    ),
    base: "/images/feature-2-base.jpg",
    result: "/images/feature-2-final.jpg",
    baseAlt: "Glass perfume bottle with a gold cap on a stone plinth",
    resultAlt: "The perfume bottle surrounded by white flowers in golden light",
    label: "Compare original and generated product image",
    odId: "feature-compare-precision",
    reverse: true,
  },
  {
    title: "Move a product into a new setting",
    description: (
      <>
        Compare the headphones on a plain backdrop with the desktop scene. To
        move a product independently of its background,{" "}
        <Link href="/decomposer">separate a photo into movable layers</Link>.
      </>
    ),
    base: "/images/feature-3-base.jpg",
    result: "/images/feature-3-final.jpg",
    baseAlt: "Dark over-ear headphones against a plain backdrop",
    resultAlt: "Over-ear headphones on a desk beside a laptop",
    label: "Compare original and generated campaign image",
    odId: "feature-compare-product-visual",
  },
];

const useCases = [
  {
    title: "E-commerce & Online Stores",
    description:
      "Build clean product listings, remove distracting scenes, and align every SKU to the same visual system.",
    base: "/images/use-case-1-base.jpg",
    result: "/images/use-case-1-final.jpg",
    baseAlt: "White sneakers against a pale studio background",
    resultAlt: "White sneakers on a wooden floor beside a rug",
    label: "Compare original and Pixworks e-commerce result",
    odId: "use-case-commerce",
    compareOdId: "use-case-compare-commerce",
  },
  {
    title: "Social Media & Creators",
    description:
      "Turn quick captures into polished posts with prompt-based background, style, and lighting updates.",
    base: "/images/use-case-2-base.jpg",
    result: "/images/use-case-2-final.jpg",
    baseAlt: "Woman holding a cup at a sidewalk café",
    resultAlt: "Café portrait in warm evening light",
    label: "Compare original and Pixworks creator result",
    odId: "use-case-social",
    compareOdId: "use-case-compare-social",
  },
  {
    title: "Professional Marketing",
    description:
      "Create campaign-ready product visuals without waiting for a full retouching pipeline.",
    base: "/images/use-case-3-base.jpg",
    result: "/images/use-case-3-final.jpg",
    baseAlt: "Dropper bottle on a plain grey surface",
    resultAlt: "Pixworks AI marketing image result",
    label: "Compare original and Pixworks marketing result",
    odId: "use-case-marketing",
    compareOdId: "use-case-compare-marketing",
  },
  {
    title: "Photography & Personal Use",
    description:
      "Restore old shots, improve lighting, or remove unwanted objects with simple instructions.",
    base: "/images/use-case-4-base.jpg",
    result: "/images/use-case-4-final.jpg",
    baseAlt: "Faded outdoor family portrait",
    resultAlt: "Family portrait with restored color and contrast",
    label: "Compare original and Pixworks personal result",
    odId: "use-case-personal",
    compareOdId: "use-case-compare-personal",
  },
];

function formatPercent(rate: string) {
  const percentage = Number(rate) * 100;
  return `${percentage.toLocaleString("en-US", {
    maximumFractionDigits: 4,
  })}%`;
}

function CompareSlider({
  base,
  result,
  baseAlt,
  resultAlt,
  label,
  className = "feature-image compare-slider",
  odId,
}: {
  base: string;
  result: string;
  baseAlt: string;
  resultAlt: string;
  label: string;
  className?: string;
  odId: string;
}) {
  const [position, setPosition] = useState(50);

  return (
    <div
      className={className}
      data-od-id={odId}
      style={{ "--position": `${position}%` } as CSSProperties}
    >
      <Image
        width={1448}
        height={1086}
        sizes="(max-width: 760px) 90vw, 560px"
        alt={baseAlt}
        className="compare-base"
        src={base}
      />
      <div className="compare-overlay">
        <Image
          width={1448}
          height={1086}
          sizes="(max-width: 760px) 90vw, 560px"
          alt={resultAlt}
          src={result}
        />
      </div>
      <div aria-hidden="true" className="compare-handle">
        <span />
      </div>
      <input
        aria-label={label}
        className="compare-range"
        max="100"
        min="0"
        onChange={(event) => setPosition(Number(event.target.value))}
        type="range"
        value={position}
      />
    </div>
  );
}

export function PrototypeHome({
  signupCredits,
  userId,
}: {
  signupCredits: number;
  userId: string | null;
}) {
  const signupNote =
    signupCredits > 0
      ? `New accounts receive ${signupCredits.toLocaleString("en-US")} signup credits.`
      : "Choose a credit pack to fund your first generation.";
  const faqs = [
    {
      question: "What is Pixworks AI?",
      answer:
        "Generate an image from a prompt, guide a new composition with a reference photo, or combine several references.",
    },
    {
      question: "Do I need to sign up?",
      answer: (
        <>
          Sign in with Google to generate an image. {signupNote} The Generate
          Images button shows the credit cost for your settings.{" "}
          <Link href="/pricing">Compare credit packs</Link>.
        </>
      ),
    },
    {
      question: "What files are supported?",
      answer: "Upload JPEG, PNG, or WebP reference images up to 24 MB each.",
    },
    {
      question: "Can I use my images commercially?",
      answer: (
        <>
          The <Link href="/terms">terms of use</Link> prohibit rights-infringing
          content. For licensing questions about a particular image or
          commercial use, <Link href="/contact">contact Pixworks</Link>.
        </>
      ),
    },
  ];
  const [model, setModel] = useState<Model>("Pixworks AI 4.0");
  const [modelOpen, setModelOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState("Default");
  const [resolution, setResolution] = useState("2K");
  const [recentSlide, setRecentSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [openFaqs, setOpenFaqs] = useState(() => new Set([0]));
  const [uploads, setUploads] = useState<
    Array<{ name: string; previewUrl: string; file: File }>
  >([]);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [quoteResult, setQuoteResult] = useState<{
    key: string;
    quote: PricingQuoteResponse | null;
    error: string | null;
  } | null>(null);
  const [generationStatus, setGenerationStatus] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [recentTasks, setRecentTasks] = useState<GenerationTaskResponse[]>([]);
  const [recentTasksLoading, setRecentTasksLoading] = useState(Boolean(userId));
  const [recentTasksError, setRecentTasksError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<ImageLightboxData | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const pricingOperation =
    uploads.length === 0
      ? "text"
      : uploads.length === 1
        ? "single_reference"
        : "fusion";
  const promptPlaceholder =
    uploads.length === 0
      ? 'Describe the image you want to generate, such as "A luxury skincare product on a reflective blue glass surface".'
      : uploads.length === 1
        ? 'Describe how you want to update the image, such as "Change her outfit to a black evening dress and replace the background with a luxury hotel."'
        : 'Describe how you want to reference these images: "Put the person from image 1 into the scene from image 2 while keeping their appearance consistent."';
  const quoteKey = [
    modelConfiguration[model].id,
    pricingOperation,
    resolution.toLowerCase(),
    uploads.length,
  ].join(":");
  const activeQuote = quoteResult?.key === quoteKey ? quoteResult.quote : null;
  const quoteError = quoteResult?.key === quoteKey ? quoteResult.error : null;
  const quoteLoading = quoteResult?.key !== quoteKey;

  useEffect(() => {
    if (
      carouselPaused ||
      recentTasksLoading ||
      recentTasksError ||
      recentTasks.length > 0
    ) {
      return;
    }
    const timer = window.setInterval(
      () => setRecentSlide((current) => (current + 1) % recentImages.length),
      3600,
    );
    return () => window.clearInterval(timer);
  }, [
    carouselPaused,
    recentTasks.length,
    recentTasksError,
    recentTasksLoading,
  ]);

  useEffect(() => {
    if (!userId) return;

    const controller = new AbortController();
    void fetch("/api/tasks", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Recent tasks could not be loaded.");
        return response.json() as Promise<{ tasks: GenerationTaskResponse[] }>;
      })
      .then(({ tasks }) => {
        setRecentTasks(
          tasks
            .filter((task) => task.taskKind !== "decomposition")
            .slice(0, 10),
        );
        setRecentSlide(0);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setRecentTasks([]);
        setRecentTasksError("Recent tasks could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecentTasksLoading(false);
      });

    return () => controller.abort();
  }, [userId]);

  useEffect(() => {
    const controller = new AbortController();

    void fetch("/api/pricing/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productModel: modelConfiguration[model].id,
        operation: pricingOperation,
        resolution: resolution.toLowerCase(),
        inputCount: uploads.length,
      }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = (await response.json()) as
          PricingQuoteResponse | { error?: { message?: string } };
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
  }, [model, pricingOperation, quoteKey, resolution, uploads.length]);

  function selectModel(nextModel: Model) {
    setModel(nextModel);
    setModelOpen(false);
    const configuration = modelConfiguration[nextModel];
    if (!configuration.resolutions.includes(resolution)) {
      setResolution(configuration.resolutions[0]);
    }
    setUploads((current) => {
      const retained = current.slice(0, configuration.maxImages);
      current
        .slice(configuration.maxImages)
        .forEach((upload) => URL.revokeObjectURL(upload.previewUrl));
      return retained;
    });
  }

  function handleUploads(files: FileList | null) {
    if (!files) return;
    const selectedFiles = Array.from(files);
    const validFiles = selectedFiles.filter(
      (file) =>
        ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
        file.size <= 24 * 1024 * 1024,
    );
    const maxImages = modelConfiguration[model].maxImages;
    const availableSlots = Math.max(0, maxImages - uploads.length);

    if (validFiles.length === 0) {
      setUploadMessage("Choose JPEG, PNG, or WEBP images up to 24MB each.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    const additions = validFiles.slice(0, availableSlots).map((file) => ({
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      file,
    }));

    setUploads((current) => [...current, ...additions]);

    const invalidCount = selectedFiles.length - validFiles.length;
    if (validFiles.length > availableSlots) {
      setUploadMessage(
        `This model supports up to ${maxImages} reference images.`,
      );
    } else if (invalidCount > 0) {
      setUploadMessage(
        `${invalidCount} unsupported ${invalidCount === 1 ? "file was" : "files were"} skipped.`,
      );
    } else {
      setUploadMessage(null);
    }

    if (inputRef.current) inputRef.current.value = "";
  }

  function removeUpload(index: number) {
    setUploads((current) => {
      const removed = current[index];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return current.filter((_, uploadIndex) => uploadIndex !== index);
    });
    setUploadMessage(null);
  }

  async function deleteRecentTask(taskId: string) {
    const response = await fetch(`/api/tasks/${taskId}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(body?.error ?? "The image could not be deleted.");
    }

    setRecentTasks((current) => current.filter((task) => task.id !== taskId));
  }

  async function handleGenerate() {
    if (!userId) {
      void signIn("google", { callbackUrl: "/" });
      return;
    }
    if (!activeQuote || generating) return;
    if (!prompt.trim()) {
      setGenerationError("Enter a prompt before generating an image.");
      return;
    }

    setGenerating(true);
    setGenerationError(null);

    try {
      let imageUrls: string[] = [];
      if (uploads.length > 0) {
        setGenerationStatus(
          `Uploading ${uploads.length} reference ${
            uploads.length === 1 ? "image" : "images"
          }…`,
        );
        imageUrls = await Promise.all(
          uploads.map(async (item) => {
            const safeName =
              item.name
                .normalize("NFKD")
                .replace(/[^a-zA-Z0-9._-]+/g, "-")
                .replace(/^-+|-+$/g, "") || "reference";
            const blob = await upload(
              `inputs/${userId}/${crypto.randomUUID()}-${safeName}`,
              item.file,
              {
                access: "public",
                contentType: item.file.type,
                handleUploadUrl: "/api/uploads",
                multipart: item.file.size > 4 * 1024 * 1024,
              },
            );
            return blob.url;
          }),
        );
      }

      setGenerationStatus("Generating image…");
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productModel: modelConfiguration[model].id,
          prompt: prompt.trim(),
          aspectRatio: ratio === "Default" ? "default" : ratio,
          resolution: resolution.toLowerCase(),
          imageUrls,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const body = (await response.json()) as
        GenerationTaskResponse | { error?: { message?: string } };

      if (!response.ok) {
        throw new Error(
          "error" in body
            ? body.error?.message
            : "The image could not be generated.",
        );
      }

      const completedTask = body as GenerationTaskResponse;
      setRecentTasksError(null);
      setRecentTasks((current) =>
        [
          completedTask,
          ...current.filter((task) => task.id !== completedTask.id),
        ].slice(0, 10),
      );
      setRecentSlide(0);
      setGenerationStatus(null);
    } catch (error) {
      setGenerationStatus(null);
      setGenerationError(
        error instanceof Error
          ? error.message
          : "The image could not be generated.",
      );
    } finally {
      setGenerating(false);
    }
  }

  function toggleFaq(index: number) {
    setOpenFaqs((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  return (
    <div data-od-id="reference-style-home">
      <section className="hero" data-od-id="hero-editor">
        <div className="hero-content">
          <div className="editor-heading">
            <h1>AI Image Generator</h1>
            <p>
              Generate product shots, portraits, and campaign-ready visuals from
              prompts or reference images in Pixworks AI.
            </p>
            <p className="signup-credit-note">
              {!userId && <>Sign in with Google to generate. {signupNote} </>}
              See the credit cost on the Generate Images button.{" "}
              <Link href="/pricing">Compare credit packs</Link>.
            </p>
          </div>
          <div className="ai-editor-container" data-od-id="ai-editor-container">
            <div className="editor-main">
              <section
                className="form-section"
                data-od-id="editor-form-section"
              >
                <div className="form-scroll">
                  <div className="section">
                    <div className="op-title">Model</div>
                    <div
                      className={`model-select ${modelOpen ? "open" : ""}`}
                      data-od-id="model-dropdown"
                    >
                      <button
                        className="model-current"
                        onClick={() => setModelOpen((current) => !current)}
                        type="button"
                      >
                        <span>
                          <span className="model-title">{model}</span>
                          <span className="model-desc">
                            {modelDescriptions[model]}
                          </span>
                        </span>
                        <span className="chevron">⌄</span>
                      </button>
                      <div className="model-menu">
                        {(Object.keys(modelDescriptions) as Model[]).map(
                          (option) => (
                            <button
                              className={`model-option ${
                                model === option ? "active" : ""
                              }`}
                              key={option}
                              onClick={() => selectModel(option)}
                              type="button"
                            >
                              <span className="model-title">{option}</span>
                              <span className="model-desc">
                                {modelDescriptions[option]}
                              </span>
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                    <div className="quick-grid" data-od-id="quick-model-select">
                      {(Object.keys(modelDescriptions) as Model[]).map(
                        (option) => (
                          <button
                            className={`quick-card ${
                              model === option ? "active" : ""
                            }`}
                            key={option}
                            onClick={() => selectModel(option)}
                            type="button"
                          >
                            <span className="spark">✦</span>
                            {option}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                  <div className="section">
                    <div className="upload-heading">
                      <div className="op-title">Reference Image (Optional)</div>
                      <span>
                        {uploads.length}/{modelConfiguration[model].maxImages}
                      </span>
                    </div>
                    <input
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      multiple
                      onChange={(event) => handleUploads(event.target.files)}
                      ref={inputRef}
                      type="file"
                    />
                    {uploads.length === 0 ? (
                      <button
                        className="upload-area"
                        data-od-id="upload-area"
                        onClick={() => inputRef.current?.click()}
                        type="button"
                      >
                        <span>
                          <span className="upload-icon">↑</span>
                          <span className="upload-button">Upload Images</span>
                          <p className="upload-formats">
                            We accept JPEG, PNG or WEBP formats up to 24MB
                          </p>
                        </span>
                      </button>
                    ) : (
                      <div
                        aria-label="Uploaded reference images"
                        className="upload-gallery"
                        data-od-id="upload-gallery"
                      >
                        {uploads.map((upload, index) => {
                          const imageName = `image${index + 1}`;

                          return (
                            <figure
                              className="upload-thumbnail"
                              key={upload.previewUrl}
                            >
                              <img alt={imageName} src={upload.previewUrl} />
                              <figcaption>{imageName}</figcaption>
                              <button
                                aria-label={`Remove ${imageName}`}
                                className="remove-upload"
                                onClick={() => removeUpload(index)}
                                title={`Remove ${imageName}`}
                                type="button"
                              >
                                −
                              </button>
                            </figure>
                          );
                        })}
                        {uploads.length <
                          modelConfiguration[model].maxImages && (
                          <button
                            aria-label="Add more reference images"
                            className="add-upload"
                            onClick={() => inputRef.current?.click()}
                            type="button"
                          >
                            <span>+</span>
                            Add
                          </button>
                        )}
                      </div>
                    )}
                    {uploadMessage && (
                      <p className="upload-message" role="status">
                        {uploadMessage}
                      </p>
                    )}
                  </div>
                  <div className="section">
                    <div className="op-title">Prompt</div>
                    <textarea
                      className="prompt-textarea"
                      maxLength={1000}
                      onChange={(event) => setPrompt(event.target.value)}
                      placeholder={promptPlaceholder}
                      value={prompt}
                    />
                    <div className="character-count">{prompt.length}/1000</div>
                    <div className="op-title">Try these examples</div>
                    <div className="chips-container" data-od-id="example-chips">
                      {examples.map((example) => (
                        <button
                          className="chip"
                          key={example.label}
                          onClick={() => setPrompt(example.prompt)}
                          type="button"
                        >
                          {example.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="section">
                    <div className="op-title">Aspect Ratio</div>
                    <div
                      className="ratio-grid"
                      data-choice="ratio"
                      data-od-id="aspect-ratio-grid"
                    >
                      {ratios.map(([label, visual]) => (
                        <button
                          className={`ratio-option ${
                            ratio === label ? "active" : ""
                          }`}
                          key={label}
                          onClick={() => setRatio(label)}
                          type="button"
                        >
                          <span className={`ratio-visual ${visual}`} />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="section">
                    <div className="op-title">Image Resolution</div>
                    <div
                      className="resolution-grid"
                      data-choice="resolution"
                      data-od-id="resolution-grid"
                    >
                      {modelConfiguration[model].resolutions.map((option) => (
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
                <div className="form-footer">
                  <button
                    className="generate-button"
                    data-od-id="generate-button"
                    disabled={
                      quoteLoading ||
                      !activeQuote ||
                      generating ||
                      !prompt.trim()
                    }
                    onClick={() => void handleGenerate()}
                    type="button"
                  >
                    {generationStatus ??
                      (quoteLoading
                        ? "Calculating price..."
                        : activeQuote
                          ? `Generate Images (${activeQuote.finalChargeCredits} credits)`
                          : "Pricing unavailable")}
                  </button>
                  <div className="pricing-summary" aria-live="polite">
                    {generationError ? (
                      generationError
                    ) : activeQuote && !quoteLoading ? (
                      <>
                        Baseline {activeQuote.providerBaselineCredits} ·
                        Discount {formatPercent(activeQuote.discountRate)}
                      </>
                    ) : quoteError ? (
                      quoteError
                    ) : (
                      "Loading the active price book…"
                    )}
                  </div>
                </div>
              </section>
              <section
                className="result-section"
                data-od-id="recent-tasks-section"
              >
                <div className="history-section">
                  <div className="history-header">
                    <div className="history-title">Recent Tasks</div>
                    <Link className="view-all-link" href="/tasks">
                      View All -&gt;
                    </Link>
                  </div>
                  {recentTasksLoading ? (
                    <div className="empty-state recent-tasks-empty">
                      <div>
                        <strong>Loading recent tasks…</strong>
                      </div>
                    </div>
                  ) : recentTasksError ? (
                    <div className="empty-state recent-tasks-empty">
                      <div>
                        <strong>{recentTasksError}</strong>
                      </div>
                    </div>
                  ) : recentTasks.length > 0 ? (
                    <div
                      aria-label="Your recent Pixworks tasks"
                      className="history-list recent-task-list"
                      data-od-id="authenticated-recent-tasks"
                    >
                      {recentTasks.map((task, index) => (
                        <article
                          className="history-card task-card recent-task-list-card"
                          data-od-id={`recent-task-${index + 1}`}
                          key={task.id}
                        >
                          <div className="task-card-media">
                            {task.imageUrl ? (
                              <button
                                aria-label={`Open recent task ${index + 1}`}
                                className="recent-image-trigger"
                                onClick={() =>
                                  setLightboxImage({
                                    taskId: task.id,
                                    imageUrl: task.imageUrl!,
                                    alt: task.prompt,
                                    prompt: task.prompt,
                                    referenceImageUrls:
                                      task.referenceImageUrls ?? [],
                                    downloadName: `pixworks-${task.id}.png`,
                                  })
                                }
                                type="button"
                              >
                                <img alt={task.prompt} src={task.imageUrl} />
                              </button>
                            ) : (
                              <div className="empty-state">
                                <strong>
                                  {task.status === "processing"
                                    ? "Processing"
                                    : "Failed"}
                                </strong>
                              </div>
                            )}
                          </div>
                          <div className="history-card-body">
                            <h3>{task.prompt}</h3>
                            <p>
                              {task.productModel === "pixworks_4"
                                ? "Pixworks AI 4.0"
                                : "Pixworks AI 4.0 Pro"}{" "}
                              ·{" "}
                              {task.status === "succeeded"
                                ? "Complete"
                                : task.status === "processing"
                                  ? "Processing"
                                  : "Failed"}
                            </p>
                          </div>
                          {task.imageUrl && (
                            <a
                              aria-label={`Download recent task ${index + 1}`}
                              className="task-download"
                              download={`pixworks-${task.id}.png`}
                              href={task.imageUrl}
                              title="Download image"
                            >
                              <CircleArrowDown aria-hidden="true" size={24} />
                            </a>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div
                      aria-label="Pixworks recent image examples"
                      className="recent-carousel"
                      data-od-id="empty-recent-carousel"
                      onMouseEnter={() => setCarouselPaused(true)}
                      onMouseLeave={() => setCarouselPaused(false)}
                    >
                      <div className="recent-carousel-track">
                        {recentImages.map((image, index) => (
                          <figure
                            className={`recent-slide ${
                              recentSlide === index ? "active" : ""
                            }`}
                            data-od-id={image.odId}
                            key={image.src}
                          >
                            <button
                              aria-label={`Open recent example ${index + 1}`}
                              className="recent-slide-image-trigger"
                              onClick={() =>
                                setLightboxImage({
                                  imageUrl: image.src,
                                  alt: image.alt,
                                  prompt: image.prompt,
                                  referenceImageUrls: [],
                                  downloadName: `pixworks-example-${index + 1}.jpg`,
                                })
                              }
                              type="button"
                            >
                              <Image
                                alt={image.alt}
                                src={image.src}
                                width={887}
                                height={1774}
                                sizes="(max-width: 760px) 90vw, 420px"
                              />
                            </button>
                            <a
                              aria-label={`Download recent example ${index + 1}`}
                              className="task-download recent-slide-download"
                              download={`pixworks-example-${index + 1}.jpg`}
                              href={image.src}
                              title="Download image"
                            >
                              <CircleArrowDown aria-hidden="true" size={24} />
                            </a>
                          </figure>
                        ))}
                      </div>
                      <button
                        aria-label="Previous recent image"
                        className="carousel-arrow carousel-prev"
                        onClick={() =>
                          setRecentSlide(
                            (recentSlide - 1 + recentImages.length) %
                              recentImages.length,
                          )
                        }
                        type="button"
                      >
                        ‹
                      </button>
                      <button
                        aria-label="Next recent image"
                        className="carousel-arrow carousel-next"
                        onClick={() =>
                          setRecentSlide(
                            (recentSlide + 1) % recentImages.length,
                          )
                        }
                        type="button"
                      >
                        ›
                      </button>
                      <div
                        aria-label="Recent image slides"
                        className="carousel-dots"
                      >
                        {recentImages.map((image, index) => (
                          <button
                            aria-current={
                              recentSlide === index ? "true" : undefined
                            }
                            aria-label={`Show slide ${index + 1}`}
                            className={`carousel-dot ${
                              recentSlide === index ? "active" : ""
                            }`}
                            key={image.src}
                            onClick={() => setRecentSlide(index)}
                            type="button"
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      </section>

      {lightboxImage && (
        <ImageLightbox
          image={lightboxImage}
          onClose={() => setLightboxImage(null)}
          onDelete={deleteRecentTask}
        />
      )}

      <section className="section-band" data-od-id="feature-sections">
        <div className="container">
          {features.map((feature) => (
            <div
              className={`image-text-section ${
                feature.reverse ? "reverse" : ""
              }`}
              key={feature.title}
            >
              <div className="image-text-content">
                <h2>{feature.title}</h2>
                <p>{feature.description}</p>
                {feature.odId === "feature-compare-precision" && (
                  <p>
                    Try a similar shot with your own bottle photo. Choose
                    Pixworks AI 4.0, 2K, and 4:3. Suggested prompt: “Keep the
                    bottle and gold cap centered on the stone. Add white flowers
                    around the edges and warm light from the left. Preserve the
                    label.”
                  </p>
                )}
              </div>
              <CompareSlider {...feature} />
            </div>
          ))}
        </div>
      </section>

      <section className="section-band alt" data-od-id="use-cases">
        <div className="container">
          <h2 className="section-title">Ways to use the AI image generator</h2>
          <div className="use-cases-grid">
            {useCases.map((useCase) => (
              <article
                className="use-case"
                data-od-id={useCase.odId}
                key={useCase.title}
              >
                <CompareSlider
                  {...useCase}
                  className="use-case-media compare-slider"
                  odId={useCase.compareOdId}
                />
                <h3>{useCase.title}</h3>
                <p>{useCase.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section-band" data-od-id="why-use">
        <div className="container">
          <h2 className="section-title">Why Use Pixworks AI Photo Generator</h2>
          <div className="why-use-grid">
            <article className="why-use-item">
              <div className="why-use-icon">✎</div>
              <h3>Generate from a prompt</h3>
              <p>
                Product shots, portrait concepts, lifestyle scenes, and style
                variations live in one browser-accessible generator.
              </p>
            </article>
            <article className="why-use-item">
              <div className="why-use-icon">◐</div>
              <h3>Guide a scene with references</h3>
              <p>
                Upload a reference, then describe the subject, lighting, or background you want to change.
              </p>
            </article>
            <article className="why-use-item">
              <div className="why-use-icon">◎</div>
              <h3>Choose an output size</h3>
              <p>
                Choose a model to see its supported resolutions. The credit estimate updates when you change the output size.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="section-band alt" data-od-id="how-it-works">
        <div className="container">
          <h2 className="section-title">
            How to Use Pixworks AI Photo Generator
          </h2>
          <div className="steps-visual">
            <div className="steps-list">
              {[
                [
                  "Select Your Pixworks Model",
                  "Pick a model and one of its supported output resolutions.",
                ],
                [
                  "Upload Reference Images",
                  "Add optional JPEG, PNG, or WEBP images up to 24MB each to guide the output.",
                ],
                [
                  "Describe the Image",
                  "Tell Pixworks AI what subject, scene, lighting, or style to generate.",
                ],
                [
                  "Generate & Download",
                  "Preview the result, save the task, and export a high-resolution image.",
                ],
              ].map(([title, description], index) => (
                <div className="step-item" key={title}>
                  <div className="step-number">{index + 1}</div>
                  <div className="step-content">
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="visual-card">
              <Image
                width={1448}
                height={1086}
                sizes="(max-width: 760px) 90vw, 520px"
                alt="Generator controls for choosing a model, adding references, and entering a prompt"
                src="/images/how-to.jpg"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="section-band alt" data-od-id="faq">
        <div className="container">
          <h2 className="section-title">FAQ</h2>
          <div className="faq-list">
            {faqs.map((faq, index) => (
              <article
                className={`faq-item ${openFaqs.has(index) ? "open" : ""}`}
                key={faq.question}
              >
                <button
                  className="faq-question"
                  onClick={() => toggleFaq(index)}
                  type="button"
                >
                  {faq.question}
                  <span className="faq-toggle">⌄</span>
                </button>
                <div className="faq-answer">{faq.answer}</div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
