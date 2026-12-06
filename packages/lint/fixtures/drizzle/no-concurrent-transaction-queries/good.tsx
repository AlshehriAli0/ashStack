declare const db: { transaction: <T>(fn: (tx: { select: () => Promise<unknown> }) => Promise<T>) => Promise<T> };

export const run = () =>
  db.transaction(async tx => {
    const a = await tx.select();
    const b = await tx.select();
    return [a, b];
  });
