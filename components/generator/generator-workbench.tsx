"use client";

import {
  ChevronDown,
  ImagePlus,
  Images,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import Image from "next/image";
import { useMemo, useRef, useState } from "react";

import { SignInButton } from "@/components/auth/sign-in-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Model = "pixworks_4" | "pixworks_4_pro";
type Mode = "single" | "fusion";

const examples = [
  "Product photo",
  "Portrait lighting",
  "Social ad scene",
  "Style variation",
  "Campaign background",
];

const examplePrompts: Record<string, string> = {
  "Product photo":
    "A premium skincare bottle on a blue glass surface, soft studio light, crisp label, clean commercial photography.",
  "Portrait lighting":
    "A cinematic editorial portrait with soft rim light, natural skin texture, and a deep cobalt background.",
  "Social ad scene":
    "A vibrant social media campaign image with generous text space, energetic color, and a polished lifestyle composition.",
  "Style variation":
    "Keep the subject consistent while transforming the scene into a refined contemporary editorial style.",
  "Campaign background":
    "Place the subject in a minimal campaign set with sculptural shadows and a luminous blue gradient.",
};

const ratios = ["Auto", "1:1", "4:3", "3:4", "3:2", "2:3", "9:16", "16:9", "21:9"];

export function GeneratorWorkbench({
  signedIn,
}: {
  signedIn: boolean;
}) {
  const [mode, setMode] = useState<Mode>("single");
  const [model, setModel] = useState<Model>("pixworks_4");
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState("Auto");
  const [resolution, setResolution] = useState("2K");
  const [uploads, setUploads] = useState<Array<{ name: string; url: string }>>(
    [],
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const allowedResolutions =
    model === "pixworks_4" ? ["2K", "3K", "4K"] : ["1K", "2K"];
  const maxImages = model === "pixworks_4" ? 14 : 10;

  const estimatedCredits = useMemo(() => {
    if (model === "pixworks_4") return 35;
    const output = resolution === "1K" ? 45 : 90;
    return output + Math.max(0, uploads.length - 1) * 3;
  }, [model, resolution, uploads.length]);

  function selectModel(next: Model) {
    setModel(next);
    const nextOptions = next === "pixworks_4" ? ["2K", "3K", "4K"] : ["1K", "2K"];
    if (!nextOptions.includes(resolution)) {
      setResolution(nextOptions[0]);
    }
    setUploads((current) => current.slice(0, next === "pixworks_4" ? 14 : 10));
  }

  function handleFiles(files: FileList | null) {
    if (!files) return;
    const valid = Array.from(files)
      .filter((file) =>
        ["image/jpeg", "image/png", "image/webp"].includes(file.type),
      )
      .filter((file) => file.size <= 24 * 1024 * 1024)
      .slice(0, mode === "single" ? 1 : maxImages)
      .map((file) => ({ name: file.name, url: URL.createObjectURL(file) }));

    setUploads((current) =>
      mode === "single"
        ? valid.slice(0, 1)
        : [...current, ...valid].slice(0, maxImages),
    );
  }

  function changeMode(next: Mode) {
    setMode(next);
    if (next === "single") {
      setUploads((current) => current.slice(0, 1));
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="grid min-h-[690px] lg:grid-cols-[0.92fr_1.08fr]">
        <section className="border-b border-slate-200 bg-white lg:border-r lg:border-b-0">
          <div className="max-h-[760px] space-y-7 overflow-y-auto p-5 sm:p-7">
            <div className="grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
              <button
                className={cn(
                  "rounded-xl px-3 py-2.5 text-sm font-bold transition",
                  mode === "single"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-800",
                )}
                onClick={() => changeMode("single")}
                type="button"
              >
                AI Image Generation
              </button>
              <button
                className={cn(
                  "rounded-xl px-3 py-2.5 text-sm font-bold transition",
                  mode === "fusion"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-800",
                )}
                onClick={() => changeMode("fusion")}
                type="button"
              >
                Multi Image Fusion
              </button>
            </div>

            <fieldset>
              <legend className="mb-3 text-sm font-black text-slate-950">
                Model
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    id: "pixworks_4" as const,
                    title: "Pixworks AI 4.0",
                    description: "Fast, flexible everyday creation",
                  },
                  {
                    id: "pixworks_4_pro" as const,
                    title: "Pixworks AI 4.0 Pro",
                    description: "Sharper detail and precise edits",
                  },
                ].map((item) => (
                  <button
                    className={cn(
                      "rounded-2xl border p-4 text-left transition",
                      model === item.id
                        ? "border-blue-500 bg-blue-50 ring-3 ring-blue-500/10"
                        : "border-slate-200 hover:border-blue-300",
                    )}
                    key={item.id}
                    onClick={() => selectModel(item.id)}
                    type="button"
                  >
                    <span className="flex items-center gap-2 text-sm font-black text-slate-950">
                      <Sparkles className="size-4 text-blue-600" />
                      {item.title}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      {item.description}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <label
                  className="text-sm font-black text-slate-950"
                  htmlFor="reference-upload"
                >
                  Reference {mode === "fusion" ? "images" : "image"}
                </label>
                {mode === "fusion" && (
                  <span className="text-xs font-semibold text-slate-500">
                    {uploads.length}/{maxImages}
                  </span>
                )}
              </div>
              <input
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                id="reference-upload"
                multiple={mode === "fusion"}
                onChange={(event) => handleFiles(event.target.files)}
                ref={inputRef}
                type="file"
              />
              <button
                className="flex min-h-36 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-5 text-center transition hover:border-blue-400 hover:bg-blue-50"
                onClick={() => inputRef.current?.click()}
                type="button"
              >
                <span className="grid size-11 place-items-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/20">
                  <UploadCloud className="size-5" />
                </span>
                <span className="mt-3 text-sm font-black text-blue-700">
                  Upload {mode === "fusion" ? "images" : "an image"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  JPEG, PNG or WebP · up to 24 MB each
                </span>
              </button>
              {uploads.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {uploads.map((upload, index) => (
                    <div
                      className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200"
                      key={`${upload.name}-${index}`}
                    >
                      {/* Local object URLs are intentionally rendered without next/image. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        alt={upload.name}
                        className="size-full object-cover"
                        src={upload.url}
                      />
                      <button
                        aria-label={`Remove ${upload.name}`}
                        className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-slate-950/75 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                        onClick={() =>
                          setUploads((current) =>
                            current.filter((_, itemIndex) => itemIndex !== index),
                          )
                        }
                        type="button"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  className="text-sm font-black text-slate-950"
                  htmlFor="prompt"
                >
                  Prompt
                </label>
                <span className="text-xs font-semibold text-slate-400">
                  {prompt.length}/1000
                </span>
              </div>
              <textarea
                className="min-h-32 w-full resize-y rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                id="prompt"
                maxLength={1000}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Describe the image you want to create..."
                value={prompt}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {examples.map((example) => (
                  <button
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-300 hover:text-blue-700"
                    key={example}
                    onClick={() => setPrompt(examplePrompts[example])}
                    type="button"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>

            <fieldset>
              <legend className="mb-3 text-sm font-black text-slate-950">
                Aspect ratio
              </legend>
              <div className="flex flex-wrap gap-2">
                {ratios.map((item) => (
                  <button
                    className={cn(
                      "min-w-14 rounded-xl border px-3 py-2 text-xs font-bold",
                      ratio === item
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-slate-200 text-slate-600 hover:border-blue-300",
                    )}
                    key={item}
                    onClick={() => setRatio(item)}
                    type="button"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-3 text-sm font-black text-slate-950">
                Resolution
              </legend>
              <div className="flex gap-2">
                {allowedResolutions.map((item) => (
                  <button
                    className={cn(
                      "min-w-18 rounded-xl border px-4 py-2 text-xs font-bold",
                      resolution === item
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-slate-200 text-slate-600 hover:border-blue-300",
                    )}
                    key={item}
                    onClick={() => setResolution(item)}
                    type="button"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="border-t border-slate-200 bg-white p-5 sm:p-6">
            {signedIn ? (
              <Button
                className="h-13 w-full"
                disabled={!prompt.trim() || (mode === "fusion" && uploads.length < 2)}
                type="button"
              >
                <Sparkles className="size-4" />
                Generate · {estimatedCredits} credits
              </Button>
            ) : (
              <SignInButton
                callbackUrl="/"
                className="h-13 w-full"
                label={`Sign in to generate · ${estimatedCredits} credits`}
              />
            )}
            <p className="mt-2 text-center text-xs text-slate-400">
              Credits are pre-charged and fully refunded if generation fails.
            </p>
          </div>
        </section>

        <section className="relative min-h-[520px] overflow-hidden bg-slate-950 p-5 sm:p-7">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(37,99,235,0.3),transparent_32%),radial-gradient(circle_at_85%_80%,rgba(14,165,233,0.18),transparent_28%)]" />
          <div className="relative flex h-full flex-col">
            <div className="flex items-center justify-between text-white">
              <div>
                <p className="text-xs font-bold tracking-[0.18em] text-blue-300 uppercase">
                  Recent work
                </p>
                <h2 className="mt-1 text-lg font-black">
                  Made with Pixworks AI
                </h2>
              </div>
              <Button asChild size="sm" variant="outline">
                <a href="/tasks">
                  View all
                  <ChevronDown className="size-4 -rotate-90" />
                </a>
              </Button>
            </div>

            <div className="mt-6 grid flex-1 grid-cols-2 gap-3">
              {[
                ["/images/scene-1.jpg", "Blue glass product campaign"],
                ["/images/scene-2.jpg", "Editorial portrait concept"],
                ["/images/scene-3.jpg", "Campaign-ready lifestyle scene"],
              ].map(([src, alt], index) => (
                <figure
                  className={cn(
                    "relative overflow-hidden rounded-2xl border border-white/10 bg-white/5",
                    index === 0 && "col-span-2",
                  )}
                  key={src}
                >
                  <Image
                    alt={alt}
                    className="object-cover transition duration-500 hover:scale-[1.02]"
                    fill
                    sizes={index === 0 ? "(max-width: 1024px) 100vw, 50vw" : "25vw"}
                    src={src}
                  />
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent p-4 pt-12 text-xs font-semibold text-white">
                    {alt}
                  </figcaption>
                </figure>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 p-4 text-white backdrop-blur">
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                {mode === "fusion" ? (
                  <Images className="size-4 text-blue-300" />
                ) : uploads.length ? (
                  <ImagePlus className="size-4 text-blue-300" />
                ) : (
                  <Sparkles className="size-4 text-blue-300" />
                )}
                {mode === "fusion"
                  ? `${uploads.length} fusion references selected`
                  : uploads.length
                    ? "Reference-guided generation"
                    : "Text-to-image generation"}
              </span>
              <span className="text-xs font-bold text-blue-300">
                {model === "pixworks_4" ? "AI 4.0" : "AI 4.0 Pro"} · {resolution}
              </span>
            </div>
          </div>
        </section>
      </div>
    </Card>
  );
}
