import { sql } from "drizzle-orm";

declare const db: {
  transaction: <T>(fn: (tx: { execute: (q: unknown) => Promise<void> }) => Promise<T>) => Promise<T>;
};

export const withTenant = <T,>(tenantId: string, fn: () => Promise<T>) =>
  db.transaction(async tx => {
    await tx.execute(sql`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`);
    return fn();
  });
