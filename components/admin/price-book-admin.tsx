"use client";

import { CheckCircle2, CopyPlus, Save } from "lucide-react";
import { useMemo, useState } from "react";

import type {
  AdminPriceBook,
  AdminPriceRule,
  PriceBookAdminResponse,
} from "@/lib/pricing/admin-contracts";

const DEFAULT_PAGE_SIZE = 20;

type EditableBook = {
  defaultProfitRate: string;
  defaultDiscountRate: string;
  rules: AdminPriceRule[];
};

function draftFromBook(book: AdminPriceBook): EditableBook {
  return {
    defaultProfitRate: book.defaultProfitRate,
    defaultDiscountRate: book.defaultDiscountRate,
    rules: book.rules.map((rule) => ({ ...rule })),
  };
}

function nextVersion(books: AdminPriceBook[]) {
  const date = new Date().toISOString().slice(0, 10);
  const suffixes = books
    .map((book) => book.version.match(new RegExp(`^${date}\\.(\\d+)$`)))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .map((match) => Number(match[1]));
  return `${date}.${Math.max(0, ...suffixes) + 1}`;
}

function modelLabel(model: AdminPriceRule["productModel"]) {
  return model === "pixworks_4" ? "Pixworks AI 4.0" : "Pixworks AI 4.0 Pro";
}

function operationLabel(operation: AdminPriceRule["operation"]) {
  return {
    text: "Text",
    single_reference: "Single reference",
    fusion: "Fusion",
    editor: "Editor",
  }[operation];
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function PriceBookAdmin({
  adminEmail,
  initialBooks,
}: {
  adminEmail: string;
  initialBooks: AdminPriceBook[];
}) {
  const initialSelection =
    initialBooks.find((book) => book.status === "draft") ??
    initialBooks.find((book) => book.status === "active") ??
    initialBooks[0];
  const [books, setBooks] = useState(initialBooks);
  const [selectedId, setSelectedId] = useState(initialSelection?.id ?? "");
  const [editable, setEditable] = useState<EditableBook | null>(
    initialSelection ? draftFromBook(initialSelection) : null,
  );
  const [version, setVersion] = useState(() => nextVersion(initialBooks));
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const selectedBook = useMemo(
    () => books.find((book) => book.id === selectedId) ?? null,
    [books, selectedId],
  );
  const activeBook = books.find((book) => book.status === "active") ?? null;
  const canEdit = selectedBook?.status === "draft";
  const totalRecords = editable?.rules.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const pageStart = (currentPage - 1) * pageSize;
  const visibleRules =
    editable?.rules.slice(pageStart, pageStart + pageSize) ?? [];

  function selectBook(bookId: string, collection = books) {
    const book = collection.find((candidate) => candidate.id === bookId);
    setSelectedId(bookId);
    setEditable(book ? draftFromBook(book) : null);
    setCurrentPage(1);
    setMessage(null);
  }

  async function runAction(
    body: Record<string, unknown>,
    successMessage: string,
  ) {
    setBusyAction(String(body.action));
    setMessage(null);
    try {
      const response = await fetch("/api/admin/price-books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as
        PriceBookAdminResponse | { error?: { message?: string } };
      if (!response.ok) {
        throw new Error(
          "error" in result
            ? result.error?.message
            : "The price-book action failed.",
        );
      }

      const payload = result as PriceBookAdminResponse;
      setBooks(payload.books);
      const nextSelectedId = payload.selectedId ?? selectedId;
      selectBook(nextSelectedId, payload.books);
      setMessage({ kind: "success", text: successMessage });
      if (body.action === "clone") setVersion(nextVersion(payload.books));
    } catch (error) {
      setMessage({
        kind: "error",
        text:
          error instanceof Error
            ? error.message
            : "The price-book action failed.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  function updateBookField(
    field: "defaultProfitRate" | "defaultDiscountRate",
    value: string,
  ) {
    setEditable((current) => (current ? { ...current, [field]: value } : null));
  }

  function updateRule(
    index: number,
    field:
      | "providerOutputCredits"
      | "includedInputCount"
      | "extraInputCredits"
      | "profitRateOverride"
      | "discountRateOverride",
    value: string,
  ) {
    setEditable((current) => {
      if (!current) return null;
      const rules = current.rules.map((rule, ruleIndex) => {
        if (ruleIndex !== index) return rule;
        if (field === "includedInputCount") {
          return { ...rule, [field]: Number(value) };
        }
        return {
          ...rule,
          [field]:
            (field === "profitRateOverride" ||
              field === "discountRateOverride") &&
            value === ""
              ? null
              : value,
        };
      });
      return { ...current, rules };
    });
  }

  function saveDraft() {
    if (!selectedBook || !editable) return;
    void runAction(
      {
        action: "update",
        priceBookId: selectedBook.id,
        defaultProfitRate: editable.defaultProfitRate,
        defaultDiscountRate: editable.defaultDiscountRate,
        rules: editable.rules.map((rule) => ({
          productModel: rule.productModel,
          operation: rule.operation,
          resolution: rule.resolution,
          providerOutputCredits: rule.providerOutputCredits,
          includedInputCount: rule.includedInputCount,
          extraInputCredits: rule.extraInputCredits,
          profitRateOverride: rule.profitRateOverride,
          discountRateOverride: rule.discountRateOverride,
        })),
      },
      `Draft ${selectedBook.version} was saved.`,
    );
  }

  function activateDraft() {
    if (!selectedBook || !editable) return;
    if (
      !window.confirm(
        `Save and activate ${selectedBook.version}? All values currently shown in the form will be saved, and the current active price book will be retired immediately.`,
      )
    ) {
      return;
    }
    void runAction(
      {
        action: "activate",
        priceBookId: selectedBook.id,
        defaultProfitRate: editable.defaultProfitRate,
        defaultDiscountRate: editable.defaultDiscountRate,
        rules: editable.rules.map((rule) => ({
          productModel: rule.productModel,
          operation: rule.operation,
          resolution: rule.resolution,
          providerOutputCredits: rule.providerOutputCredits,
          includedInputCount: rule.includedInputCount,
          extraInputCredits: rule.extraInputCredits,
          profitRateOverride: rule.profitRateOverride,
          discountRateOverride: rule.discountRateOverride,
        })),
      },
      `Price book ${selectedBook.version} is now active.`,
    );
  }

  return (
    <main className="simple-page admin-page">
      <div className="page-heading admin-heading">
        <span className="admin-eyebrow">Restricted administration</span>
        <h1>Price Books</h1>
        <p>
          Signed in as {adminEmail}. Active pricing is read-only; create a
          draft, review every rule, then activate it atomically.
        </p>
      </div>

      <section className="simple-card admin-overview">
        <div>
          <span>Active version</span>
          <strong>{activeBook?.version ?? "None"}</strong>
          <small>
            {activeBook
              ? `Effective ${formatDate(activeBook.effectiveAt)}`
              : "Generation quotes require one active price book."}
          </small>
        </div>
        <form
          className="admin-clone-form"
          onSubmit={(event) => {
            event.preventDefault();
            void runAction(
              { action: "clone", version },
              `Draft ${version} was created from the active price book.`,
            );
          }}
        >
          <label htmlFor="new-price-book-version">New draft version</label>
          <div>
            <input
              id="new-price-book-version"
              onChange={(event) => setVersion(event.target.value)}
              required
              value={version}
            />
            <button
              className="primary-button"
              disabled={busyAction !== null}
              type="submit"
            >
              <CopyPlus aria-hidden="true" size={17} />
              Clone active
            </button>
          </div>
        </form>
      </section>

      <section className="simple-card admin-editor-card">
        <div className="admin-editor-toolbar">
          <label htmlFor="price-book-selection">Price-book version</label>
          <select
            id="price-book-selection"
            onChange={(event) => selectBook(event.target.value)}
            value={selectedId}
          >
            {books.map((book) => (
              <option key={book.id} value={book.id}>
                {book.version} · {book.status}
              </option>
            ))}
          </select>
          {selectedBook && (
            <span className={`admin-status ${selectedBook.status}`}>
              {selectedBook.status}
            </span>
          )}
          <div className="admin-toolbar-actions">
            <button
              className="secondary-button"
              disabled={!canEdit || busyAction !== null}
              onClick={saveDraft}
              type="button"
            >
              <Save aria-hidden="true" size={17} />
              Save draft
            </button>
            <button
              className="primary-button"
              disabled={!canEdit || busyAction !== null}
              onClick={activateDraft}
              type="button"
            >
              <CheckCircle2 aria-hidden="true" size={17} />
              Save &amp; activate
            </button>
          </div>
        </div>

        {message && (
          <div
            aria-live="polite"
            className={`admin-message ${message.kind}`}
            role={message.kind === "error" ? "alert" : "status"}
          >
            {message.text}
          </div>
        )}

        {selectedBook && editable ? (
          <>
            <div className="admin-default-grid">
              <label>
                Default profit rate
                <input
                  disabled={!canEdit}
                  inputMode="decimal"
                  onChange={(event) =>
                    updateBookField("defaultProfitRate", event.target.value)
                  }
                  value={editable.defaultProfitRate}
                />
                <small>Decimal format: 0.200000 means 20%</small>
              </label>
              <label>
                Default discount rate
                <input
                  disabled={!canEdit}
                  inputMode="decimal"
                  onChange={(event) =>
                    updateBookField("defaultDiscountRate", event.target.value)
                  }
                  value={editable.defaultDiscountRate}
                />
                <small>Between 0 and 1; 0.100000 means 10%</small>
              </label>
            </div>

            <div className="admin-table-scroll">
              <table className="admin-price-table">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Operation</th>
                    <th>Resolution</th>
                    <th>Baseline credits</th>
                    <th>Included inputs</th>
                    <th>Extra input credits</th>
                    <th>Profit override</th>
                    <th>Discount override</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRules.map((rule, pageIndex) => {
                    const index = pageStart + pageIndex;
                    return (
                      <tr key={rule.id}>
                        <td>{modelLabel(rule.productModel)}</td>
                        <td>{operationLabel(rule.operation)}</td>
                        <td>{rule.resolution.toUpperCase()}</td>
                        <td>
                          <input
                            aria-label={`${modelLabel(rule.productModel)} ${operationLabel(rule.operation)} ${rule.resolution} baseline credits`}
                            disabled={!canEdit}
                            inputMode="numeric"
                            onChange={(event) =>
                              updateRule(
                                index,
                                "providerOutputCredits",
                                event.target.value,
                              )
                            }
                            value={rule.providerOutputCredits}
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`${modelLabel(rule.productModel)} ${operationLabel(rule.operation)} ${rule.resolution} included inputs`}
                            disabled={!canEdit}
                            inputMode="numeric"
                            min="0"
                            onChange={(event) =>
                              updateRule(
                                index,
                                "includedInputCount",
                                event.target.value,
                              )
                            }
                            type="number"
                            value={rule.includedInputCount}
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`${modelLabel(rule.productModel)} ${operationLabel(rule.operation)} ${rule.resolution} extra input credits`}
                            disabled={!canEdit}
                            inputMode="numeric"
                            onChange={(event) =>
                              updateRule(
                                index,
                                "extraInputCredits",
                                event.target.value,
                              )
                            }
                            value={rule.extraInputCredits}
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`${modelLabel(rule.productModel)} ${operationLabel(rule.operation)} ${rule.resolution} profit override`}
                            disabled={!canEdit}
                            inputMode="decimal"
                            onChange={(event) =>
                              updateRule(
                                index,
                                "profitRateOverride",
                                event.target.value,
                              )
                            }
                            placeholder="Use default"
                            value={rule.profitRateOverride ?? ""}
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`${modelLabel(rule.productModel)} ${operationLabel(rule.operation)} ${rule.resolution} discount override`}
                            disabled={!canEdit}
                            inputMode="decimal"
                            onChange={(event) =>
                              updateRule(
                                index,
                                "discountRateOverride",
                                event.target.value,
                              )
                            }
                            placeholder="Use default"
                            value={rule.discountRateOverride ?? ""}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="admin-table-pagination">
              <label>
                Rows per page
                <select
                  aria-label="Rows per page"
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setCurrentPage(1);
                  }}
                  value={pageSize}
                >
                  {[20, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <span>
                {totalRecords === 0 ? 0 : pageStart + 1}–
                {Math.min(pageStart + pageSize, totalRecords)} of {totalRecords}
              </span>
              <div>
                <button
                  className="secondary-button"
                  disabled={currentPage === 1}
                  onClick={() =>
                    setCurrentPage((page) => Math.max(1, page - 1))
                  }
                  type="button"
                >
                  Previous
                </button>
                <span>
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  className="secondary-button"
                  disabled={currentPage === totalPages}
                  onClick={() =>
                    setCurrentPage((page) => Math.min(totalPages, page + 1))
                  }
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <strong>No price books are configured.</strong>
          </div>
        )}
      </section>
    </main>
  );
}
