import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { priceBooks, priceRules } from "@/lib/db/schema";
import {
  type AdminPriceBook,
  type AdminPriceRule,
  hasCompletePriceRuleSet,
} from "@/lib/pricing/admin-contracts";

export class PriceBookAdminError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PriceBookAdminError";
  }
}

function serializeRule(rule: typeof priceRules.$inferSelect): AdminPriceRule {
  return {
    id: rule.id,
    productModel: rule.productModel as AdminPriceRule["productModel"],
    operation: rule.operation as AdminPriceRule["operation"],
    resolution: rule.resolution as AdminPriceRule["resolution"],
    providerOutputCredits: rule.providerOutputCredits.toString(),
    includedInputCount: rule.includedInputCount,
    extraInputCredits: rule.extraInputCredits.toString(),
    profitRateOverride: rule.profitRateOverride,
    discountRateOverride: rule.discountRateOverride,
  };
}

export async function listAdminPriceBooks(): Promise<AdminPriceBook[]> {
  const books = await db
    .select()
    .from(priceBooks)
    .orderBy(desc(priceBooks.createdAt), desc(priceBooks.version));
  const rules = await db
    .select()
    .from(priceRules)
    .orderBy(
      asc(priceRules.productModel),
      asc(priceRules.operation),
      asc(priceRules.resolution),
    );
  const rulesByBook = new Map<string, AdminPriceRule[]>();
  rules.forEach((rule) => {
    const collection = rulesByBook.get(rule.priceBookId) ?? [];
    collection.push(serializeRule(rule));
    rulesByBook.set(rule.priceBookId, collection);
  });

  return books.map((book) => ({
    id: book.id,
    version: book.version,
    status: book.status as AdminPriceBook["status"],
    defaultProfitRate: book.defaultProfitRate,
    defaultDiscountRate: book.defaultDiscountRate,
    effectiveAt: book.effectiveAt.toISOString(),
    createdAt: book.createdAt.toISOString(),
    rules: rulesByBook.get(book.id) ?? [],
  }));
}

async function lockPriceBooks(
  transaction: Parameters<Parameters<typeof db.transaction>[0]>[0],
) {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtextextended('pixworks-price-books', 0))`,
  );
}

export async function cloneActivePriceBook(version: string) {
  return db.transaction(async (transaction) => {
    await lockPriceBooks(transaction);

    const [existing] = await transaction
      .select({ id: priceBooks.id })
      .from(priceBooks)
      .where(eq(priceBooks.version, version))
      .limit(1);
    if (existing) {
      throw new PriceBookAdminError(
        409,
        "PRICE_BOOK_VERSION_EXISTS",
        "That price-book version already exists.",
      );
    }

    const [active] = await transaction
      .select()
      .from(priceBooks)
      .where(eq(priceBooks.status, "active"))
      .limit(1)
      .for("update");
    if (!active) {
      throw new PriceBookAdminError(
        409,
        "ACTIVE_PRICE_BOOK_MISSING",
        "There is no active price book to clone.",
      );
    }

    const activeRules = await transaction
      .select()
      .from(priceRules)
      .where(eq(priceRules.priceBookId, active.id));
    if (!hasCompletePriceRuleSet(activeRules)) {
      throw new PriceBookAdminError(
        409,
        "ACTIVE_PRICE_BOOK_INCOMPLETE",
        "The active price book does not contain every required rule.",
      );
    }

    const [draft] = await transaction
      .insert(priceBooks)
      .values({
        version,
        status: "draft",
        defaultProfitRate: active.defaultProfitRate,
        defaultDiscountRate: active.defaultDiscountRate,
        effectiveAt: new Date(),
      })
      .returning({ id: priceBooks.id });

    await transaction.insert(priceRules).values(
      activeRules.map((rule) => ({
        priceBookId: draft.id,
        productModel: rule.productModel,
        operation: rule.operation,
        resolution: rule.resolution,
        providerOutputCredits: rule.providerOutputCredits,
        includedInputCount: rule.includedInputCount,
        extraInputCredits: rule.extraInputCredits,
        profitRateOverride: rule.profitRateOverride,
        discountRateOverride: rule.discountRateOverride,
      })),
    );

    return draft.id;
  });
}

export async function updateDraftPriceBook(input: {
  priceBookId: string;
  defaultProfitRate: string;
  defaultDiscountRate: string;
  rules: Array<{
    productModel: string;
    operation: string;
    resolution: string;
    providerOutputCredits: string;
    includedInputCount: number;
    extraInputCredits: string;
    profitRateOverride: string | null;
    discountRateOverride: string | null;
  }>;
}) {
  await db.transaction(async (transaction) => {
    await lockPriceBooks(transaction);
    const [book] = await transaction
      .select({ status: priceBooks.status })
      .from(priceBooks)
      .where(eq(priceBooks.id, input.priceBookId))
      .limit(1)
      .for("update");
    if (!book) {
      throw new PriceBookAdminError(
        404,
        "PRICE_BOOK_NOT_FOUND",
        "The price book was not found.",
      );
    }
    if (book.status !== "draft") {
      throw new PriceBookAdminError(
        409,
        "PRICE_BOOK_NOT_DRAFT",
        "Only draft price books can be edited.",
      );
    }

    await transaction
      .update(priceBooks)
      .set({
        defaultProfitRate: input.defaultProfitRate,
        defaultDiscountRate: input.defaultDiscountRate,
      })
      .where(eq(priceBooks.id, input.priceBookId));
    await transaction
      .delete(priceRules)
      .where(eq(priceRules.priceBookId, input.priceBookId));
    await transaction.insert(priceRules).values(
      input.rules.map((rule) => ({
        priceBookId: input.priceBookId,
        productModel: rule.productModel,
        operation: rule.operation,
        resolution: rule.resolution,
        providerOutputCredits: BigInt(rule.providerOutputCredits),
        includedInputCount: rule.includedInputCount,
        extraInputCredits: BigInt(rule.extraInputCredits),
        profitRateOverride: rule.profitRateOverride,
        discountRateOverride: rule.discountRateOverride,
      })),
    );
  });
}

export async function activateDraftPriceBook(input: {
  priceBookId: string;
  defaultProfitRate: string;
  defaultDiscountRate: string;
  rules: Array<{
    productModel: string;
    operation: string;
    resolution: string;
    providerOutputCredits: string;
    includedInputCount: number;
    extraInputCredits: string;
    profitRateOverride: string | null;
    discountRateOverride: string | null;
  }>;
}) {
  await db.transaction(async (transaction) => {
    await lockPriceBooks(transaction);
    const [draft] = await transaction
      .select()
      .from(priceBooks)
      .where(eq(priceBooks.id, input.priceBookId))
      .limit(1)
      .for("update");
    if (!draft) {
      throw new PriceBookAdminError(
        404,
        "PRICE_BOOK_NOT_FOUND",
        "The price book was not found.",
      );
    }
    if (draft.status !== "draft") {
      throw new PriceBookAdminError(
        409,
        "PRICE_BOOK_NOT_DRAFT",
        "Only a draft price book can be activated.",
      );
    }

    if (!hasCompletePriceRuleSet(input.rules)) {
      throw new PriceBookAdminError(
        409,
        "PRICE_BOOK_INCOMPLETE",
        "The draft does not contain every required pricing rule.",
      );
    }

    await transaction
      .update(priceBooks)
      .set({
        defaultProfitRate: input.defaultProfitRate,
        defaultDiscountRate: input.defaultDiscountRate,
      })
      .where(eq(priceBooks.id, input.priceBookId));
    await transaction
      .delete(priceRules)
      .where(eq(priceRules.priceBookId, input.priceBookId));
    await transaction.insert(priceRules).values(
      input.rules.map((rule) => ({
        priceBookId: input.priceBookId,
        productModel: rule.productModel,
        operation: rule.operation,
        resolution: rule.resolution,
        providerOutputCredits: BigInt(rule.providerOutputCredits),
        includedInputCount: rule.includedInputCount,
        extraInputCredits: BigInt(rule.extraInputCredits),
        profitRateOverride: rule.profitRateOverride,
        discountRateOverride: rule.discountRateOverride,
      })),
    );

    await transaction
      .update(priceBooks)
      .set({ status: "retired" })
      .where(
        and(
          eq(priceBooks.status, "active"),
          sql`${priceBooks.id} <> ${input.priceBookId}`,
        ),
      );
    await transaction
      .update(priceBooks)
      .set({ status: "active", effectiveAt: new Date() })
      .where(eq(priceBooks.id, input.priceBookId));
  });
}
