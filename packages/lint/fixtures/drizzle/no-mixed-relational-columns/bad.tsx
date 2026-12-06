declare const db: { query: { users: { findMany: (opts: unknown) => Promise<unknown[]> } } };

export const listUsers = () => db.query.users.findMany({ columns: { id: true, passwordHash: false } });
