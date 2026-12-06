declare const db: {
  selectDistinctOn: (cols: unknown[]) => {
    from: (t: unknown) => { orderBy: (...cols: unknown[]) => Promise<unknown[]> };
  };
};
declare const posts: { authorId: unknown; createdAt: unknown };
declare const desc: (c: unknown) => unknown;

export const latestPerAuthor = () =>
  db.selectDistinctOn([posts.authorId]).from(posts).orderBy(posts.authorId, desc(posts.createdAt));
