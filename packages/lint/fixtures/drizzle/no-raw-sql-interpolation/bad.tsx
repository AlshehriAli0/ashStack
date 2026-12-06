import { sql } from "drizzle-orm";

export const unsafeFilter = (col: string) => sql.raw(`SELECT * FROM users WHERE name = '${col}'`);
