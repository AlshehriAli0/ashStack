declare const db: {
  insert: (t: unknown) => { values: (v: unknown) => Promise<void> };
  transaction: <T>(fn: (tx: { insert: (t: unknown) => { values: (v: unknown) => Promise<void> } }) => Promise<T>) => Promise<T>;
};
declare const users: unknown;

export const createUser = () =>
  db.transaction(async tx => {
    await db.insert(users).values({ name: "Alice" });
    await tx.insert(users).values({ name: "Bob" });
  });
