import { sql } from "drizzle-orm";

declare const db: { select: () => { from: (t: unknown) => { where: (c: unknown) => Promise<unknown[]> } } };
declare const accounts: { id: unknown };

export const lockAccount = (id: string) =>
  db.select().from(accounts).where(sql`${accounts.id} = ${id} FOR UPDATE`);
