import { index, pgTable, text } from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  { id: text("id").primaryKey(), email: text("email").notNull() },
  table => [index("users_email_idx").on(table.email)]
);
