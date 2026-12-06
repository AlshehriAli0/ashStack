import { sql } from "drizzle-orm";

declare const db: { select: (cols: unknown) => { from: (t: unknown) => Promise<unknown[]> } };
declare const users: unknown;

export const countUsers = () => db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(users);
