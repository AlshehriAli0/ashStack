import { pgTable, text } from "drizzle-orm/pg-core";

const users = pgTable("users", {
  id: text("id").primaryKey(),
});

export const getUserTable = () => users;
