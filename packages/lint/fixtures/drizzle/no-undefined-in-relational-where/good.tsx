declare const db: { query: { users: { findMany: (opts: unknown) => Promise<unknown[]> } } };

export const listUsers = (email?: string) =>
  db.query.users.findMany({ where: email ? { email } : {} });
