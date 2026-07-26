import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  schemaFilter: ["pixworks"],
  migrations: {
    schema: "pixworks",
    table: "__drizzle_migrations",
  },
  dbCredentials: {
    url:
      process.env.DIRECT_DATABASE_URL ??
      "postgresql://postgres:postgres@127.0.0.1:5432/postgres",
  },
  strict: true,
  verbose: true,
});
