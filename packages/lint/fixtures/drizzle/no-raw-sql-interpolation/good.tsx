import { sql } from "drizzle-orm";

export const safeFilter = (name: string) => sql`SELECT * FROM users WHERE name = ${name}`;
export const staticRaw = sql.raw("CURRENT_TIMESTAMP");
