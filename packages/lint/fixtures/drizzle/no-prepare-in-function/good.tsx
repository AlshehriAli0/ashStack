declare const db: {
  select: () => {
    from: (t: unknown) => {
      where: (c: unknown) => { prepare: (name: string) => { execute: (p: unknown) => Promise<unknown[]> } };
    };
  };
};
declare const users: { id: unknown };
declare const eq: (a: unknown, b: unknown) => unknown;
declare const sql: { placeholder: (name: string) => unknown };

const getUserStmt = db.select().from(users).where(eq(users.id, sql.placeholder("id"))).prepare("get_user");

export const getUser = (id: string) => getUserStmt.execute({ id });
