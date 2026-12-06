import { sql } from "drizzle-orm";

declare const db: { select: (cols: unknown) => { from: (t: unknown) => Promise<unknown[]> } };
declare const users: { email: unknown };

export const listEmails = () => db.select({ lowerEmail: sql<string>`lower(${users.email})` }).from(users);
