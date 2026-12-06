declare const db: {
  insert: (t: unknown) => { values: (v: unknown) => { returning: () => Promise<unknown[]> } };
};
declare const users: unknown;

export const createUser = async (name: string) => {
  const [user] = await db.insert(users).values({ name }).returning();
  return user;
};
