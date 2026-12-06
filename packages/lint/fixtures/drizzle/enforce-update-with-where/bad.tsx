declare const db: { update: (t: unknown) => { set: (v: unknown) => { where: (c: unknown) => Promise<void> } } };
declare const users: unknown;

export const resetAll = () => db.update(users).set({ active: false });
