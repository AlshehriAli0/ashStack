declare const db: {
  select: () => {
    from: (t: unknown) => {
      $dynamic: () => { where: (c: unknown) => { where: (c: unknown) => Promise<unknown[]> } };
    };
  };
};
declare const users: { role: unknown; active: unknown };
declare const eq: (a: unknown, b: unknown) => unknown;

export const list = () =>
  db.select().from(users).$dynamic().where(eq(users.role, "admin")).where(eq(users.active, true));
