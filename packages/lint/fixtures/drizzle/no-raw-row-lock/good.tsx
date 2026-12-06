declare const db: {
  select: () => {
    from: (t: unknown) => { where: (c: unknown) => { for: (mode: string) => Promise<unknown[]> } };
  };
};
declare const accounts: { id: unknown };
declare const eq: (a: unknown, b: unknown) => unknown;

export const lockAccount = (id: string) => db.select().from(accounts).where(eq(accounts.id, id)).for("update");
