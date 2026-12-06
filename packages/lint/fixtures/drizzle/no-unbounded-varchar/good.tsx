import { pgTable, text, varchar } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  name: text("name").notNull(),
  code: varchar("code", { length: 16 }).notNull(),
});
