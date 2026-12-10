import {
  bigint,
  bigserial,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AdapterAccount } from "next-auth/adapters";

import type { DecompositionStoredManifest } from "@/lib/decomposition/contracts";

export const pixworksSchema = pgSchema("pixworks");

export const ledgerType = pixworksSchema.enum("ledger_type", [
  "trial_grant",
  "purchase",
  "generation_precharge",
  "generation_refund",
  "manual_adjustment",
]);

export const taskStatus = pixworksSchema.enum("task_status", [
  "processing",
  "succeeded",
  "failed",
]);

export const paymentStatus = pixworksSchema.enum("payment_status", [
  "created",
  "paid",
  "expired",
  "failed",
]);

export const users = pixworksSchema.table(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("display_name"),
    email: text("email").notNull(),
    emailVerified: timestamp("email_verified_at", {
      mode: "date",
      withTimezone: true,
    }),
    image: text("avatar_url"),
    provisionedAt: timestamp("provisioned_at", {
      mode: "date",
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
    lastLoginAt: timestamp("last_login_at", {
      mode: "date",
      withTimezone: true,
    }),
    updatedAt: timestamp("updated_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("users_email_unique").on(table.email),
    index("users_provisioned_at_idx").on(table.provisionedAt),
  ],
);

export const authAccounts = pixworksSchema.table(
  "auth_accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccount["type"]>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (table) => [
    primaryKey({
      columns: [table.provider, table.providerAccountId],
      name: "auth_accounts_provider_pk",
    }),
    index("auth_accounts_user_id_idx").on(table.userId),
  ],
);

export const authSessions = pixworksSchema.table(
  "auth_sessions",
  {
    sessionToken: text("session_token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expires: timestamp("expires_at", {
      mode: "date",
      withTimezone: true,
    }).notNull(),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("auth_sessions_user_id_idx").on(table.userId),
    index("auth_sessions_expires_at_idx").on(table.expires),
  ],
);

export const creditAccounts = pixworksSchema.table(
  "credit_accounts",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    balance: bigint("balance", { mode: "bigint" })
      .default(sql`0`)
      .notNull(),
    version: bigint("version", { mode: "bigint" })
      .default(sql`0`)
      .notNull(),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check("credit_accounts_balance_nonnegative", sql`${table.balance} >= 0`),
    check("credit_accounts_version_nonnegative", sql`${table.version} >= 0`),
  ],
);

export const creditLedger = pixworksSchema.table(
  "credit_ledger",
  {
    id: bigserial("id", { mode: "bigint" }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    type: ledgerType("type").notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    balanceAfter: bigint("balance_after", { mode: "bigint" }).notNull(),
    taskId: uuid("task_id"),
    paymentId: uuid("payment_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("credit_ledger_idempotency_key_unique").on(
      table.idempotencyKey,
    ),
    index("credit_ledger_user_created_idx").on(table.userId, table.createdAt),
    index("credit_ledger_task_id_idx").on(table.taskId),
    index("credit_ledger_payment_id_idx").on(table.paymentId),
  ],
);

export const priceBooks = pixworksSchema.table(
  "price_books",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    version: text("version").notNull(),
    status: text("status").notNull(),
    defaultProfitRate: numeric("default_profit_rate", {
      precision: 9,
      scale: 6,
    })
      .default("0.000000")
      .notNull(),
    defaultDiscountRate: numeric("default_discount_rate", {
      precision: 9,
      scale: 6,
    })
      .default("0.000000")
      .notNull(),
    effectiveAt: timestamp("effective_at", {
      mode: "date",
      withTimezone: true,
    }).notNull(),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("price_books_version_unique").on(table.version),
    uniqueIndex("price_books_single_active_unique")
      .on(table.status)
      .where(sql`${table.status} = 'active'`),
    check(
      "price_books_status_valid",
      sql`${table.status} in ('draft', 'active', 'retired')`,
    ),
    check(
      "price_books_profit_rate_nonnegative",
      sql`${table.defaultProfitRate} >= 0`,
    ),
    check(
      "price_books_discount_rate_valid",
      sql`${table.defaultDiscountRate} >= 0 and ${table.defaultDiscountRate} <= 1`,
    ),
  ],
);

export const priceRules = pixworksSchema.table(
  "price_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    priceBookId: uuid("price_book_id")
      .notNull()
      .references(() => priceBooks.id, { onDelete: "restrict" }),
    productModel: text("product_model").notNull(),
    operation: text("operation").notNull(),
    resolution: text("resolution").notNull(),
    providerOutputCredits: bigint("provider_output_credits", {
      mode: "bigint",
    }).notNull(),
    includedInputCount: integer("included_input_count").notNull(),
    extraInputCredits: bigint("extra_input_credits", {
      mode: "bigint",
    }).notNull(),
    profitRateOverride: numeric("profit_rate_override", {
      precision: 9,
      scale: 6,
    }),
    discountRateOverride: numeric("discount_rate_override", {
      precision: 9,
      scale: 6,
    }),
  },
  (table) => [
    uniqueIndex("price_rules_lookup_unique").on(
      table.priceBookId,
      table.productModel,
      table.operation,
      table.resolution,
    ),
    index("price_rules_price_book_id_idx").on(table.priceBookId),
    check(
      "price_rules_product_model_valid",
      sql`${table.productModel} in ('pixworks_4', 'pixworks_4_pro', 'pixworks_4_5')`,
    ),
    check(
      "price_rules_operation_valid",
      sql`${table.operation} in ('text', 'single_reference', 'fusion', 'editor')`,
    ),
    check(
      "price_rules_resolution_valid",
      sql`${table.resolution} in ('1k', '1.5k', '2k', '3k', '4k')`,
    ),
    check(
      "price_rules_output_credits_nonnegative",
      sql`${table.providerOutputCredits} >= 0`,
    ),
    check(
      "price_rules_included_input_count_nonnegative",
      sql`${table.includedInputCount} >= 0`,
    ),
    check(
      "price_rules_extra_input_credits_nonnegative",
      sql`${table.extraInputCredits} >= 0`,
    ),
    check(
      "price_rules_profit_override_nonnegative",
      sql`${table.profitRateOverride} is null or ${table.profitRateOverride} >= 0`,
    ),
    check(
      "price_rules_discount_override_valid",
      sql`${table.discountRateOverride} is null or (${table.discountRateOverride} >= 0 and ${table.discountRateOverride} <= 1)`,
    ),
  ],
);

export const payments = pixworksSchema.table(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    packCode: text("pack_code").notNull(),
    amountUsdCents: integer("amount_usd_cents").notNull(),
    credits: bigint("credits", { mode: "bigint" }).notNull(),
    stripePriceId: text("stripe_price_id").notNull(),
    stripeCheckoutSessionId: text("stripe_checkout_session_id"),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    status: paymentStatus("status").default("created").notNull(),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
    paidAt: timestamp("paid_at", {
      mode: "date",
      withTimezone: true,
    }),
  },
  (table) => [
    uniqueIndex("payments_checkout_session_unique").on(
      table.stripeCheckoutSessionId,
    ),
    index("payments_user_created_idx").on(table.userId, table.createdAt),
    check(
      "payments_pack_code_valid",
      sql`${table.packCode} in ('starter', 'pro')`,
    ),
    check("payments_amount_positive", sql`${table.amountUsdCents} > 0`),
    check("payments_credits_positive", sql`${table.credits} > 0`),
  ],
);

export const stripeEvents = pixworksSchema.table(
  "stripe_events",
  {
    eventId: text("event_id").primaryKey(),
    eventType: text("event_type").notNull(),
    payloadSha256: text("payload_sha256").notNull(),
    status: text("status").default("processing").notNull(),
    attempts: integer("attempts").default(1).notNull(),
    receivedAt: timestamp("received_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
    processedAt: timestamp("processed_at", {
      mode: "date",
      withTimezone: true,
    }),
    lastErrorCode: text("last_error_code"),
  },
  (table) => [
    index("stripe_events_status_received_idx").on(
      table.status,
      table.receivedAt,
    ),
    check(
      "stripe_events_status_valid",
      sql`${table.status} in ('processing', 'processed', 'failed')`,
    ),
    check("stripe_events_attempts_positive", sql`${table.attempts} > 0`),
  ],
);

export const tasks = pixworksSchema.table(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: taskStatus("status").default("processing").notNull(),
    taskKind: text("task_kind").default("generation").notNull(),
    productModel: text("product_model").notNull(),
    vendorModelId: text("vendor_model_id").notNull(),
    prompt: text("prompt").notNull(),
    aspectRatio: text("aspect_ratio").notNull(),
    resolution: text("resolution").notNull(),
    inputCount: integer("input_count").notNull(),
    inputBlobUrls: text("input_blob_urls")
      .array()
      .default(sql`ARRAY[]::text[]`)
      .notNull(),
    outputBlobUrl: text("output_blob_url"),
    outputWidth: integer("output_width"),
    outputHeight: integer("output_height"),
    decompositionManifest: jsonb("decomposition_manifest")
      .$type<DecompositionStoredManifest>(),
    failureCode: text("failure_code"),
    providerRequestId: text("provider_request_id"),
    clientIdempotencyKey: text("client_idempotency_key").notNull(),
    priceBookVersion: text("price_book_version").notNull(),
    providerBaselineCredits: bigint("provider_baseline_credits", {
      mode: "bigint",
    }).notNull(),
    profitRate: numeric("profit_rate", { precision: 9, scale: 6 }).notNull(),
    discountRate: numeric("discount_rate", {
      precision: 9,
      scale: 6,
    }).notNull(),
    finalChargeCredits: bigint("final_charge_credits", {
      mode: "bigint",
    }).notNull(),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", {
      mode: "date",
      withTimezone: true,
    }),
    deletedAt: timestamp("deleted_at", {
      mode: "date",
      withTimezone: true,
    }),
  },
  (table) => [
    uniqueIndex("tasks_user_idempotency_unique").on(
      table.userId,
      table.clientIdempotencyKey,
    ),
    index("tasks_user_created_idx").on(table.userId, table.createdAt),
    index("tasks_status_created_idx").on(table.status, table.createdAt),
    check(
      "tasks_product_model_valid",
      sql`${table.productModel} in ('pixworks_4', 'pixworks_4_pro', 'pixworks_4_5')`,
    ),
    check(
      "tasks_kind_valid",
      sql`${table.taskKind} in ('generation', 'editor', 'decomposition')`,
    ),
    check(
      "tasks_resolution_valid",
      sql`${table.resolution} in ('1k', '1.5k', '2k', '3k', '4k')`,
    ),
    check("tasks_input_count_nonnegative", sql`${table.inputCount} >= 0`),
    check(
      "tasks_final_charge_nonnegative",
      sql`${table.finalChargeCredits} >= 0`,
    ),
  ],
);

export type User = typeof users.$inferSelect;
export type CreditAccount = typeof creditAccounts.$inferSelect;
export type PriceBook = typeof priceBooks.$inferSelect;
export type PriceRule = typeof priceRules.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Task = typeof tasks.$inferSelect;
