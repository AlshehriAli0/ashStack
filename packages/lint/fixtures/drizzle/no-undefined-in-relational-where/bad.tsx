declare const db: { query: { users: { findMany: (opts: unknown) => Promise<unknown[]> } } };

export const listUsers = () => db.query.users.findMany({ where: { email: undefined } });
