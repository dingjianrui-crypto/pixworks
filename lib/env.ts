import "server-only";

import { z } from "zod";

const optionalSecret = z.string().min(1).optional();

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().url(),
  DIRECT_DATABASE_URL: z.string().url().optional(),
  AUTH_SECRET: z.string().min(32),
  AUTH_TRUST_HOST: z.enum(["true", "false"]).default("true"),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  ADMIN_EMAILS: z.string().default(""),
  PIXWORKS_PRIVATE_BLOB_READ_WRITE_TOKEN: optionalSecret,
  PIXWORKS_PUBLIC_BLOB_READ_WRITE_TOKEN: optionalSecret,
  BYTEPLUS_ARK_API_KEY: optionalSecret,
  BYTEPLUS_ARK_BASE_URL: z
    .string()
    .url()
    .default("https://ark.ap-southeast.bytepluses.com/api/v3"),
  BYTEPLUS_LITE_MODEL_ID: optionalSecret,
  BYTEPLUS_PRO_MODEL_ID: optionalSecret,
  VOLCENGINE_ARK_API_KEY: optionalSecret,
  VOLCENGINE_ARK_BASE_URL: z
    .string()
    .url()
    .default("https://ark.cn-beijing.volces.com/api/v3"),
  VOLCENGINE_SEEDREAM_55_MODEL_ID: z
    .string()
    .min(1)
    .default("doubao-seedream-5-5-261028"),
  VOLCENGINE_DECOMPOSITION_MODEL_ID: z
    .string()
    .min(1)
    .default("doubao-seedream-5-0-pro-260628"),
  STRIPE_SECRET_KEY: optionalSecret,
  STRIPE_WEBHOOK_SECRET: optionalSecret,
  STRIPE_STARTER_PRICE_ID: optionalSecret,
  STRIPE_PRO_PRICE_ID: optionalSecret,
  NEW_USER_CREDITS: z.coerce.number().int().nonnegative().default(200),
  MAX_ACTIVE_TASKS_PER_USER: z.coerce.number().int().positive().default(3),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(25_165_824),
  MAX_DECOMPOSITION_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(30 * 1024 * 1024),
  MAX_IMAGE_PIXELS: z.coerce.number().int().positive().default(36_000_000),
  CONTACT_EMAIL: z.email().default("contact@pixworks.io"),
  CRON_SECRET: optionalSecret,
  LOG_HASH_SECRET: optionalSecret,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .filter(Boolean)
      .join(", ");
    throw new Error(`Invalid server configuration: ${fields}`);
  }

  return parsed.data;
}

export function getConfiguredTrialCredits() {
  return Number(process.env.NEW_USER_CREDITS ?? 200);
}
