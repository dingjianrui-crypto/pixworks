"use client";

/* eslint-disable @next/next/no-img-element */

import { CircleArrowDown, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import {
  ImageLightbox,
  type ImageLightboxData,
} from "@/components/tasks/image-lightbox";
import type { GenerationTaskResponse } from "@/lib/generation/contracts";

type TaskFilter = "all" | "Pixworks AI 4.0" | "Pixworks AI 4.0 Pro";

type PrototypeTask = {
  id: string;
  title: string;
  prompt: string;
  model: Exclude<TaskFilter, "all">;
  status: "Complete" | "Processing" | "Failed";
  image: string | null;
  referenceImageUrls: string[];
};

const PAGE_SIZE = 20;

const initialTasks: PrototypeTask[] = [];

const filters: Array<{ value: TaskFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "Pixworks AI 4.0", label: "Pixworks 4.0" },
  { value: "Pixworks AI 4.0 Pro", label: "Pixworks Pro" },
];

export function PrototypeTasks() {
  const [tasks, setTasks] = useState(initialTasks);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<TaskFilter>("all");
  const [page, setPage] = useState(1);
  const [lightboxImage, setLightboxImage] = useState<ImageLightboxData | null>(
    null,
  );

  const filteredTasks = useMemo(
    () =>
      tasks.filter(
        (task) => activeFilter === "all" || task.model === activeFilter,
      ),
    [activeFilter, tasks],
  );
  const pageCount = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));
  const visibleTasks = filteredTasks.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/tasks", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Tasks could not be loaded.");
        return response.json() as Promise<{ tasks: GenerationTaskResponse[] }>;
      })
      .then(({ tasks: rows }) => {
        setTasks(
          rows.map((task) => ({
            id: task.id,
            title:
              task.taskKind === "decomposition" && !task.prompt
                ? "Automatic layer decomposition"
                : task.prompt.length > 72
                  ? `${task.prompt.slice(0, 69)}…`
                  : task.prompt,
            prompt: task.prompt,
            model:
              task.productModel === "pixworks_4"
                ? "Pixworks AI 4.0"
                : "Pixworks AI 4.0 Pro",
            status:
              task.status === "succeeded"
                ? "Complete"
                : task.status === "processing"
                  ? "Processing"
                  : "Failed",
            image: task.imageUrl,
            referenceImageUrls: task.referenceImageUrls ?? [],
          })),
        );
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  function selectFilter(filter: TaskFilter) {
    setActiveFilter(filter);
    setPage(1);
  }

  async function removeTask(taskId: string) {
    const response = await fetch(`/api/tasks/${taskId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      setTasks((current) => current.filter((task) => task.id !== taskId));
    }
  }

  return (
    <main className="simple-page" data-od-id="my-creations-page">
      <div className="page-heading">
        <h1>My Creations</h1>
        <p>
          Review recent Pixworks AI image tasks in a reference-style gallery
          with the same rounded card language and blue action color.
        </p>
      </div>

      <section className="simple-card" data-od-id="creations-card">
        <div className="toolbar" data-od-id="creation-filters">
          <div className="chips-container">
            {filters.map((filter) => (
              <button
                aria-pressed={activeFilter === filter.value}
                className={`chip ${
                  activeFilter === filter.value ? "active" : ""
                }`}
                key={filter.value}
                onClick={() => selectFilter(filter.value)}
                type="button"
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {visibleTasks.length > 0 ? (
          <div className="task-grid" data-od-id="creation-grid">
            {visibleTasks.map((task, index) => (
              <article
                className="history-card task-card"
                data-od-id={`creation-card-${index + 1}`}
                key={task.id}
              >
                <div className="task-card-media">
                  {task.image ? (
                    <button
                      aria-label={`Open task image: ${task.title}`}
                      className="recent-image-trigger"
                      onClick={() =>
                        setLightboxImage({
                          imageUrl: task.image!,
                          alt: task.prompt,
                          prompt: task.prompt,
                          referenceImageUrls: task.referenceImageUrls,
                          downloadName: `pixworks-${task.id}.png`,
                        })
                      }
                      type="button"
                    >
                      <img alt={task.title} src={task.image} />
                    </button>
                  ) : (
                    <div className="empty-state">
                      <strong>{task.status}</strong>
                    </div>
                  )}
                  <button
                    aria-label={`Delete ${task.title}`}
                    className="task-delete"
                    onClick={() => void removeTask(task.id)}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={15} />
                  </button>
                </div>
                <div className="history-card-body">
                  <h3>{task.title}</h3>
                  <p>
                    {task.model} · {task.status}
                  </p>
                </div>
                {task.image && (
                  <a
                    aria-label={`Download ${task.title}`}
                    className="task-download"
                    download={`pixworks-${task.id}.png`}
                    href={task.image}
                    title="Download image"
                  >
                    <CircleArrowDown aria-hidden="true" size={24} />
                  </a>
                )}
              </article>
            ))}
          </div>
        ) : !loading ? (
          <div className="task-grid">
            <div className="empty-state task-empty-state">
              <div>
                <strong>No matching tasks yet.</strong>
                <span>Generate a new image from the Pixworks workspace.</span>
                <Link className="view-all-link" href="/">
                  Open generator -&gt;
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        {pageCount > 1 && (
          <nav aria-label="Creation pages" className="task-pagination">
            <button
              disabled={page === 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              Previous
            </button>
            <span>
              Page {page} of {pageCount}
            </span>
            <button
              disabled={page === pageCount}
              onClick={() =>
                setPage((current) => Math.min(pageCount, current + 1))
              }
              type="button"
            >
              Next
            </button>
          </nav>
        )}
      </section>

      {lightboxImage && (
        <ImageLightbox
          image={lightboxImage}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </main>
  );
}
