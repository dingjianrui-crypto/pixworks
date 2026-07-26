import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const connectionString =
  process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DIRECT_DATABASE_URL or DATABASE_URL is required.");
}

const client = postgres(connectionString, {
  max: 1,
  onnotice: () => {},
  prepare: false,
});
const database = drizzle(client);

try {
  await migrate(database, {
    migrationsFolder: "drizzle",
    migrationsSchema: "pixworks",
    migrationsTable: "__drizzle_migrations",
  });
  console.log("Database migrations applied.");
} finally {
  await client.end();
}
