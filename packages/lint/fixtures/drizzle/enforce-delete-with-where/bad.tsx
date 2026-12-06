declare const db: { delete: (t: unknown) => { where: (c: unknown) => Promise<void> } };
declare const users: unknown;

export const wipeAll = () => db.delete(users);
