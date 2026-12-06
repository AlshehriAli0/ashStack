import { sql } from "drizzle-orm";

declare const db: { execute: (q: unknown) => Promise<void> };

export const setTenant = async (tenantId: string) => {
  await db.execute(sql`SET app.current_tenant_id = ${tenantId}`);
};
