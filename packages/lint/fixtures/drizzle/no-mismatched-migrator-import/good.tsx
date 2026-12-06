import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

export const runMigrations = (url: string) => migrate(drizzle(url), { migrationsFolder: "./drizzle" });
