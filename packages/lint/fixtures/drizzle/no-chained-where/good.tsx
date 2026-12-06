declare const db: { select: () => { from: (t: unknown) => { where: (c: unknown) => Promise<unknown[]> } } };
declare const users: { role: unknown; active: unknown };
declare const and: (...c: unknown[]) => unknown;
declare const eq: (a: unknown, b: unknown) => unknown;

export const list = () => db.select().from(users).where(and(eq(users.role, "admin"), eq(users.active, true)));
