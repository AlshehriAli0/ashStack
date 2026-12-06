declare const db: { update: (t: unknown) => { set: (v: unknown) => { where: (c: unknown) => Promise<void> } } };
declare const users: unknown;
declare const eq: (a: unknown, b: unknown) => unknown;

export const deactivateUser = (id: string) => db.update(users).set({ active: false }).where(eq(users, id));
