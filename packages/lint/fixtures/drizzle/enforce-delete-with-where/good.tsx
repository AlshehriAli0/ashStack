declare const db: { delete: (t: unknown) => { where: (c: unknown) => Promise<void> } };
declare const users: unknown;
declare const eq: (a: unknown, b: unknown) => unknown;

export const deleteUser = (id: string) => db.delete(users).where(eq(users, id));
