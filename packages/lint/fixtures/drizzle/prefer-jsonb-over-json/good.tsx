import { jsonb, pgTable, text } from "drizzle-orm/pg-core";

interface UserSettings {
  theme: "light" | "dark";
}

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  settings: jsonb("settings").$type<UserSettings>(),
});
