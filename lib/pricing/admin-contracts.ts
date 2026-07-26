import { z } from "zod";

import {
  pricingOperations,
  productModels,
  resolutions,
} from "@/lib/pricing/contracts";

export const requiredPriceRuleKeys = [
  ...(["2k", "3k", "4k"] as const).flatMap((resolution) =>
    (["text", "single_reference", "fusion"] as const).map((operation) => ({
      productModel: "pixworks_4" as const,
      operation,
      resolution,
    })),
  ),
  ...(["1k", "2k"] as const).flatMap((resolution) =>
    (["text", "single_reference", "fusion", "editor"] as const).map(
      (operation) => ({
        productModel: "pixworks_4_pro" as const,
        operation,
        resolution,
      }),
    ),
  ),
] as const;

const rateSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(?:\.\d{1,6})?$/, "Use a decimal rate such as 0.100000.");

const discountRateSchema = rateSchema.refine(
  (value) => Number(value) <= 1,
  "Discount must be between 0 and 1.",
);

const creditSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Credits must be a non-negative whole number.")
  .refine(
    (value) => BigInt(value) <= 9_223_372_036_854_775_807n,
    "Credits exceed the supported database range.",
  );

export const adminPriceRuleInputSchema = z
  .object({
    productModel: z.enum(productModels),
    operation: z.enum(pricingOperations),
    resolution: z.enum(resolutions),
    providerOutputCredits: creditSchema,
    includedInputCount: z.number().int().min(0).max(14),
    extraInputCredits: creditSchema,
    profitRateOverride: rateSchema.nullable(),
    discountRateOverride: discountRateSchema.nullable(),
  })
  .strict();

function ruleKey(rule: {
  productModel: string;
  operation: string;
  resolution: string;
}) {
  return `${rule.productModel}:${rule.operation}:${rule.resolution}`;
}

export function hasCompletePriceRuleSet(
  rules: ReadonlyArray<{
    productModel: string;
    operation: string;
    resolution: string;
  }>,
) {
  const actual = new Set(rules.map(ruleKey));
  const expected = new Set(requiredPriceRuleKeys.map(ruleKey));
  return (
    actual.size === rules.length &&
    actual.size === expected.size &&
    [...expected].every((key) => actual.has(key))
  );
}

export const priceBookAdminActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("clone"),
      version: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .regex(
          /^[a-zA-Z0-9._-]+$/,
          "Version may contain letters, numbers, dots, underscores, and hyphens.",
        ),
    })
    .strict(),
  z
    .object({
      action: z.literal("update"),
      priceBookId: z.uuid(),
      defaultProfitRate: rateSchema,
      defaultDiscountRate: discountRateSchema,
      rules: z.array(adminPriceRuleInputSchema),
    })
    .strict()
    .superRefine((value, context) => {
      if (!hasCompletePriceRuleSet(value.rules)) {
        context.addIssue({
          code: "custom",
          path: ["rules"],
          message: "The price book must contain every required pricing rule.",
        });
      }
    }),
  z
    .object({
      action: z.literal("activate"),
      priceBookId: z.uuid(),
      defaultProfitRate: rateSchema,
      defaultDiscountRate: discountRateSchema,
      rules: z.array(adminPriceRuleInputSchema),
    })
    .strict()
    .superRefine((value, context) => {
      if (!hasCompletePriceRuleSet(value.rules)) {
        context.addIssue({
          code: "custom",
          path: ["rules"],
          message: "The price book must contain every required pricing rule.",
        });
      }
    }),
]);

export type AdminPriceRule = z.infer<typeof adminPriceRuleInputSchema> & {
  id: string;
};

export type AdminPriceBook = {
  id: string;
  version: string;
  status: "draft" | "active" | "retired";
  defaultProfitRate: string;
  defaultDiscountRate: string;
  effectiveAt: string;
  createdAt: string;
  rules: AdminPriceRule[];
};

export type PriceBookAdminResponse = {
  books: AdminPriceBook[];
  selectedId?: string;
};
