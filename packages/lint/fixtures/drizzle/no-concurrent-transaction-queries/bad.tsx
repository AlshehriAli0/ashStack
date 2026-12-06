declare const db: { transaction: <T>(fn: (tx: { select: () => Promise<unknown> }) => Promise<T>) => Promise<T> };

export const run = () => db.transaction(tx => Promise.all([tx.select(), tx.select()]));
