"use client";

/* eslint-disable @next/next/no-img-element */

import { getDownloadUrl } from "@vercel/blob";
import { CircleArrowDown, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type ImageLightboxData = {
  imageUrl: string;
  alt: string;
  prompt: string;
  referenceImageUrls: string[];
  downloadName: string;
  taskId?: string;
};

type ImageLightboxProps = {
  image: ImageLightboxData;
  onClose: () => void;
  onDelete?: (taskId: string) => Promise<void>;
};

export function ImageLightbox({
  image,
  onClose,
  onDelete,
}: ImageLightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    closeRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  async function deleteImage() {
    if (!image.taskId || !onDelete) return;
    if (
      !window.confirm(
        "Delete this image? It will be removed from your recent tasks and cannot be recovered.",
      )
    ) {
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(image.taskId);
      onClose();
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "The image could not be deleted.",
      );
      setDeleting(false);
    }
  }

  return (
    <div
      className="recent-lightbox-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="recent-lightbox-title"
        aria-modal="true"
        className="recent-lightbox"
        role="dialog"
      >
        <button
          aria-label="Close image preview"
          className="recent-lightbox-close"
          onClick={onClose}
          ref={closeRef}
          type="button"
        >
          <X aria-hidden="true" size={20} />
        </button>
        <div className="recent-lightbox-image">
          <img alt={image.alt} src={image.imageUrl} />
          {image.taskId && onDelete && (
            <button
              aria-label="Delete current image"
              className="recent-lightbox-delete"
              disabled={deleting}
              onClick={() => void deleteImage()}
              title="Delete image"
              type="button"
            >
              <Trash2 aria-hidden="true" size={19} />
            </button>
          )}
          {deleteError && (
            <div className="recent-lightbox-delete-error" role="alert">
              {deleteError}
            </div>
          )}
        </div>
        <aside className="recent-lightbox-details">
          <span className="recent-lightbox-eyebrow">Recent Task</span>
          <h2 id="recent-lightbox-title">Prompt</h2>
          <p>{image.prompt}</p>

          {image.referenceImageUrls.length > 0 && (
            <div className="recent-lightbox-references">
              <h3>Reference images</h3>
              <div className="recent-lightbox-reference-grid">
                {image.referenceImageUrls.map((referenceUrl, index) => (
                  <div
                    className="recent-lightbox-reference"
                    key={`${referenceUrl}-${index}`}
                  >
                    <img
                      alt={`Reference image ${index + 1}`}
                      src={referenceUrl}
                    />
                    <a
                      aria-label={`Download reference image ${index + 1}`}
                      className="recent-lightbox-reference-download"
                      download
                      href={getDownloadUrl(referenceUrl)}
                      title={`Download reference image ${index + 1}`}
                    >
                      <CircleArrowDown aria-hidden="true" size={17} />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          <a
            className="recent-lightbox-download"
            download={image.downloadName}
            href={image.imageUrl}
          >
            <CircleArrowDown aria-hidden="true" size={21} />
            Download
          </a>
        </aside>
      </section>
    </div>
  );
}
