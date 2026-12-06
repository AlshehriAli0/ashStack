import drizzle from "../packages/lint/dist/core/rules/drizzle/index.js";
import { banTests, moduleTests } from "./harness.js";

moduleTests(drizzle, {
  "enforce-delete-with-where": {
    valid: [
      "db.delete(users).where(eq(users.id, id));",
      "db.delete(users).where(eq(users.id, id)).returning();",
      "(db.delete(users)).where(eq(users.id, id));",
      "db.transaction(t => t.delete(users).where(eq(users.id, id)));",
      "db.delete(users).where(and(eq(users.orgId, orgId), cond ? eq(users.id, id) : undefined));",
      "db.delete(users).where(and(...conditions));",
      "db.delete(users).where(filter);",
      "cache.delete(key);",
      {
        options: { drizzleObjectName: "client" },
        code: "db.delete(users); client.delete(users).where(eq(users.id, id));",
      },
    ],
    invalid: [
      { code: "db.delete(users);", errors: 1 },
      { code: "db.delete(users).returning();", errors: 1 },
      { code: "tx.delete(users);", errors: 1 },
      { code: "ctx.db.delete(users);", errors: 1 },
      { code: "db.transaction(t => t.delete(users));", errors: 1 },
      { code: "export const remove = (conn: PgTransaction) => conn.delete(users);", errors: 1 },
      { code: "db.delete(users).where(undefined);", errors: 1 },
      { code: "db.delete(users).where(void 0);", errors: 1 },
      { code: "db.delete(users).where(and());", errors: 1 },
      { code: "db.delete(users).where(or());", errors: 1 },
      { code: "db.delete(users).where(and(cond ? eq(users.id, id) : undefined));", errors: 1 },
      { code: "db.delete(users).where(cond ? eq(users.id, id) : undefined);", errors: 1 },
      { code: "db.delete(users).where(cond && eq(users.id, id));", errors: 1 },
      {
        options: { drizzleObjectName: ["client", "writer"] },
        code: "writer.delete(users);",
        errors: 1,
      },
    ],
  },
  "enforce-update-with-where": {
    valid: [
      "db.update(users).set({ active: false }).where(eq(users.id, id));",
      "db.update(users).set({ active: false }).where(eq(users.id, id)).returning();",
      "db.update(users).set({ active: false }).where(and(eq(users.orgId, orgId), opt ? eq(users.id, id) : undefined));",
      "db.transaction(t => t.update(users).set({ active: false }).where(eq(users.id, id)));",
      "cache.update(key);",
    ],
    invalid: [
      { code: "db.update(users).set({ active: false });", errors: 1 },
      { code: "db.update(users).set({ active: false }).returning();", errors: 1 },
      { code: "tx.update(users).set({ active: false });", errors: 1 },
      { code: "this.db.update(users).set({ active: false });", errors: 1 },
      { code: "db.transaction(t => t.update(users).set({ active: false }));", errors: 1 },
      { code: "db.update(users).set({ active: false }).where(undefined);", errors: 1 },
      { code: "db.update(users).set({ active: false }).where(and());", errors: 1 },
      { code: "db.update(users).set({ active: false }).where(and(cond ? eq(users.id, id) : undefined));", errors: 1 },
    ],
  },
  "no-async-default-fn": {
    valid: [
      'import { pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id").$defaultFn(() => "x") });',
      'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { updatedAt: timestamp("updated_at").$onUpdateFn(() => new Date()) });',
    ],
    invalid: [
      {
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id").$defaultFn(async () => "x") });',
        errors: 1,
      },
      {
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id").$onUpdateFn(async function () { return "x"; }) });',
        errors: 1,
      },
      {
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id").$default(async () => "x") });',
        errors: 1,
      },
    ],
  },
  "no-chained-where": {
    valid: [
      "db.select().from(users).where(and(eq(users.role, 'admin'), eq(users.active, true)));",
      "db.select().from(users).where(inArray(users.id, db.select({ id: posts.authorId }).from(posts).where(eq(posts.published, true))));",
      "const conditions = []; for (const tag of tags) { conditions.push(eq(posts.tag, tag)); } db.select().from(posts).where(and(...conditions));",
    ],
    invalid: [
      { code: "db.select().from(users).$dynamic().where(eq(users.a, 1)).where(eq(users.b, 2));", errors: 1 },
      { code: "db.update(users).set({ a: 1 }).where(eq(users.id, 1)).where(eq(users.active, true));", errors: 1 },
      { code: "db.delete(users).where(eq(users.id, 1)).where(eq(users.active, false));", errors: 1 },
      { code: "let q = db.select().from(users).$dynamic(); for (const f of filters) { q = q.where(f); }", errors: 1 },
    ],
  },
  "no-concurrent-transaction-queries": {
    valid: [
      "db.transaction(async tx => { const a = await tx.select(); const b = await tx.select(); return [a, b]; });",
      "db.transaction(tx => Promise.all([tx.select(), fetch('/api')]));",
      "db.transaction(tx => Promise.all([obj.tx(), { tx: 1 }]));",
      "Promise.all([db1.transaction(tx1 => tx1.select()), db2.transaction(tx2 => tx2.select())]);",
      "Promise.all(items.map(item => db.transaction(tx => tx.insert(u).values(item))));",
      "Promise.all([db.select(), db.select()]);",
      "const fn = (Promise: { all: (x: unknown[]) => void }) => db.transaction(tx => Promise.all([tx.select(), tx.select()]));",
    ],
    invalid: [
      { code: "db.transaction(tx => Promise.all([tx.select(), tx.select()]));", errors: 1 },
      { code: "db.transaction(tx => Promise.all(ids.map(id => tx.select(id))));", errors: 1 },
      { code: "db.transaction(tx => { const t = tx; return Promise.all([t.select(), t.select()]); });", errors: 1 },
      { code: "db.transaction(tx => Promise.allSettled([tx.select(), tx.insert(u)]));", errors: 1 },
      { code: "export const run = (tx: PgTransaction) => Promise.race([tx.select(), tx.select()]);", errors: 1 },
      {
        options: { wrappers: ["withTx"] },
        code: "withTx(tx => Promise.all([tx.select(), tx.select()]));",
        errors: 1,
      },
    ],
  },
  "no-deprecated-kit-config": {
    valid: [
      'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "postgresql", schema: "./src/schema.ts", dbCredentials: { url: process.env.DATABASE_URL! } });',
      'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "postgresql", driver: "pglite", dbCredentials: { url: "./pgdata" } });',
      'import { defineConfig } from "./local"; export default defineConfig({ strict: true, driver: "pg" });',
    ],
    invalid: [
      {
        code: 'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "postgresql", strict: true });',
        errors: 1,
      },
      {
        code: 'import { defineConfig } from "drizzle-kit"; export default defineConfig({ driver: "pg", dbCredentials: { connectionString: process.env.DATABASE_URL! } });',
        errors: 2,
      },
    ],
  },
  "no-hardcoded-config-credentials": {
    valid: [
      'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "postgresql", dbCredentials: { url: process.env.DATABASE_URL! } });',
      'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "sqlite", dbCredentials: { url: "file:./local.db" } });',
      'import { defineConfig } from "./local"; export default defineConfig({ dbCredentials: { url: "postgresql://a:b@host/db" } });',
    ],
    invalid: [
      {
        code: 'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "postgresql", dbCredentials: { url: "postgresql://admin:secret@localhost:5432/app" } });',
        errors: 1,
      },
      {
        code: 'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "postgresql", dbCredentials: { host: "localhost", password: "secret" } });',
        errors: 1,
      },
      {
        code: 'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "turso", dbCredentials: { url: process.env.DB_URL!, authToken: "tok_123" } });',
        errors: 1,
      },
    ],
  },
  "no-mismatched-migrator-import": {
    valid: [
      'import { drizzle } from "drizzle-orm/node-postgres"; import { migrate } from "drizzle-orm/node-postgres/migrator";',
      'import { drizzle } from "drizzle-orm/postgres-js"; import { migrate } from "drizzle-orm/postgres-js/migrator";',
      'import { pgTable } from "drizzle-orm/pg-core"; import { migrate } from "drizzle-orm/node-postgres/migrator";',
    ],
    invalid: [
      {
        code: 'import { drizzle } from "drizzle-orm/node-postgres"; import { migrate } from "drizzle-orm/postgres-js/migrator";',
        errors: 1,
      },
      {
        code: 'import { drizzle } from "drizzle-orm/neon-http"; import { migrate } from "drizzle-orm/neon-serverless/migrator";',
        errors: 1,
      },
    ],
  },
  "no-mixed-relational-columns": {
    valid: [
      "db.query.users.findMany({ columns: { id: true, email: true } });",
      "db.query.users.findFirst({ columns: { passwordHash: false } });",
      "db.query.users.findMany({ columns: { id: true }, with: { posts: { columns: { body: false } } } });",
      "other.findMany({ columns: { id: true, secret: false } });",
    ],
    invalid: [
      { code: "db.query.users.findMany({ columns: { id: true, passwordHash: false } });", errors: 1 },
      { code: "db.query.users.findFirst({ with: { posts: { columns: { id: true, secret: false } } } });", errors: 1 },
    ],
  },
  "no-outer-db-in-transaction": {
    valid: [
      "db.transaction(async tx => { await tx.insert(users).values(data); await tx.select().from(users); });",
      "db.transaction(async db => { await db.insert(users).values(data); });",
      "db.transaction(async tx => { await otherDb.select().from(audit); });",
      "db.transaction(async tx => { await tx.query.users.findFirst({ where: { id } }); });",
    ],
    invalid: [
      { code: "db.transaction(async tx => { await db.insert(users).values(data); });", errors: 1 },
      { code: "db.transaction(async tx => { await db.query.users.findMany(); });", errors: 1 },
      {
        code: "ctx.db.transaction(async tx => { await ctx.db.update(users).set({ a: 1 }).where(eq(users.id, 1)); });",
        errors: 1,
      },
      {
        code: "db.transaction(async tx => { await db.transaction(async tx2 => tx2.select().from(users)); });",
        errors: 1,
      },
    ],
  },
  "no-prepare-in-function": {
    valid: [
      'const stmt = db.select().from(users).where(eq(users.id, sql.placeholder("id"))).prepare("get_user"); export const getUser = (id: string) => stmt.execute({ id });',
      'export const createQueries = (db: DB) => ({ getUser: db.select().from(users).prepare("get_user") });',
      'export const runSqlite = (sqlite: Database) => sqlite.prepare("SELECT 1").all();',
    ],
    invalid: [
      {
        code: 'export const getUser = (id: string) => db.select().from(users).prepare("get_user").execute({ id });',
        errors: 1,
      },
      {
        code: 'export const getUser = (id: string) => { const s = db.select().from(users).prepare("get_user"); return s.execute({ id }); };',
        errors: 1,
      },
      {
        code: 'const a = db.select().from(users).prepare("same"); const b = db.select().from(posts).prepare("same");',
        errors: 1,
      },
      {
        code: 'const a = db.select().from(users).prepare("");',
        errors: 1,
      },
    ],
  },
  "no-raw-row-lock": {
    valid: [
      'import { sql } from "drizzle-orm"; db.select().from(users).where(eq(users.id, id)).for("update");',
      `import { sql } from "drizzle-orm"; db.execute(sql\`SELECT * FROM users WHERE id = \${id} FOR UPDATE\`);`,
    ],
    invalid: [
      {
        code: `import { sql } from "drizzle-orm"; db.select().from(users).where(sql\`\${users.id} = \${id} FOR UPDATE\`);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.select().from(users).where(sql\`\${users.id} = \${id} FOR NO KEY UPDATE\`);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.select().from(users).where(sql\`\${users.id} = \${id} FOR SHARE\`);`,
        errors: 1,
      },
    ],
  },
  "no-raw-sql-interpolation": {
    valid: [
      'import { sql } from "drizzle-orm"; sql.raw("CURRENT_TIMESTAMP");',
      'import { sql } from "drizzle-orm"; sql.raw(`NOW()`);',
      `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT \${x}\`;`,
      `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT 'ok' WHERE id = \${x}\`;`,
      `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`-- user's filter\nSELECT \${x}\`;`,
      `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT 'it''s' WHERE id = \${x}\`;`,
      'import { sql } from "./local"; export const q = (x: string) => sql.raw(x);',
    ],
    invalid: [
      {
        code: `import { sql } from "drizzle-orm"; export const q = (x: string) => sql.raw(\`SELECT \${x}\`);`,
        errors: 1,
      },
      {
        code: 'import { sql } from "drizzle-orm"; export const q = (x: string) => sql.raw(x);',
        errors: 1,
      },
      {
        code: 'import { sql as s } from "drizzle-orm/sql"; export const q = (x: string) => s.raw("a" + x);',
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT * FROM users WHERE name = '\${x}'\`;`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT * FROM users WHERE name LIKE '%\${x}%'\`;`,
        errors: 1,
      },
    ],
  },
  "no-unbounded-varchar": {
    valid: [
      'import { pgTable, text, varchar } from "drizzle-orm/pg-core"; export const u = pgTable("u", { name: text("name"), code: varchar("code", { length: 16 }) });',
      'import { pgTable, varchar } from "drizzle-orm/pg-core"; export const u = pgTable("u", { code: varchar({ length: 16 }) });',
      'import { mysqlTable, varchar } from "drizzle-orm/mysql-core"; export const u = mysqlTable("u", { code: varchar("code", { length: 16 }) });',
    ],
    invalid: [
      {
        code: 'import { pgTable, varchar } from "drizzle-orm/pg-core"; export const u = pgTable("u", { name: varchar("name") });',
        errors: 1,
      },
      {
        code: 'import { pgTable, varchar } from "drizzle-orm/pg-core"; export const u = pgTable("u", { role: varchar("role", { enum: ["a", "b"] }) });',
        errors: 1,
      },
    ],
  },
  "no-undefined-in-relational-where": {
    valid: [
      "db.query.users.findMany({ where: { active: true } });",
      "db.query.users.findFirst({ where: email ? { email } : {} });",
      "other.findMany({ where: { email: undefined } });",
    ],
    invalid: [
      { code: "db.query.users.findMany({ where: { email: undefined } });", errors: 1 },
      { code: "db.query.users.findFirst({ where: { posts: { title: undefined } } });", errors: 1 },
      { code: "tx.query.users.findMany({ where: { email: void 0 } });", errors: 1 },
    ],
  },
  "no-unmapped-sql-aggregate": {
    valid: [
      'import { sql } from "drizzle-orm"; db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(users);',
      'import { sql } from "drizzle-orm"; db.select({ total: sql<number>`count(*)::int` }).from(users);',
      'import { sql } from "drizzle-orm"; db.select({ total: sql<number>`cast(count(*) as integer)` }).from(users);',
      'import { sql } from "drizzle-orm"; db.select({ total: sql<string>`sum(amount)` }).from(orders);',
    ],
    invalid: [
      {
        code: 'import { sql } from "drizzle-orm"; db.select({ total: sql<number>`count(*)` }).from(users);',
        errors: 1,
      },
      {
        code: 'import { sql } from "drizzle-orm"; db.select({ total: sql<number>`SUM(price)` }).from(orders);',
        errors: 1,
      },
      {
        code: 'import { sql } from "drizzle-orm"; db.select({ avg: sql<number>`avg(score)::numeric` }).from(scores);',
        errors: 1,
      },
    ],
  },
  "no-unsafe-rls-session-set": {
    valid: [
      `import { sql } from "drizzle-orm"; db.transaction(async tx => { await tx.execute(sql\`SET LOCAL app.tenant = \${id}\`); });`,
      `import { sql } from "drizzle-orm"; db.transaction(async tx => { await tx.execute(sql\`SELECT set_config('app.tenant', \${id}, true)\`); });`,
      `import { sql } from "drizzle-orm"; export const setTenant = (tx: PgTransaction, id: string) => tx.execute(sql\`SET LOCAL app.tenant = \${id}\`);`,
      `import { sql } from "drizzle-orm"; await db.execute(sql\`SELECT 1\`);`,
    ],
    invalid: [
      {
        code: `import { sql } from "drizzle-orm"; await db.execute(sql\`SET app.tenant = \${id}\`);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.transaction(async tx => { await tx.execute(sql\`SET SESSION app.tenant = \${id}\`); });`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.transaction(async tx => { await tx.execute(sql\`SELECT set_config('app.tenant', \${id}, false)\`); });`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; await db.execute(sql\`SET LOCAL app.tenant = \${id}\`);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; await db.execute(sql\`SELECT set_config('app.tenant', \${id}, true)\`);`,
        errors: 1,
      },
    ],
  },
  "prefer-identity-over-serial": {
    valid: [
      'import { integer, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: integer("id").primaryKey().generatedAlwaysAsIdentity() });',
      'import { mysqlTable, serial } from "drizzle-orm/mysql-core"; export const u = mysqlTable("u", { id: serial("id").primaryKey() });',
    ],
    invalid: [
      {
        code: 'import { pgTable, serial } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: serial("id").primaryKey() });',
        errors: 1,
      },
      {
        code: 'import { bigserial, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: bigserial("id", { mode: "number" }).primaryKey() });',
        errors: 1,
      },
      {
        code: 'import { pgTable, smallserial } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: smallserial("id").primaryKey() });',
        errors: 1,
      },
    ],
  },
  "prefer-jsonb-over-json": {
    valid: [
      'import { jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { data: jsonb("data") });',
      'import { json, mysqlTable } from "drizzle-orm/mysql-core"; export const u = mysqlTable("u", { data: json("data") });',
    ],
    invalid: [
      {
        code: 'import { json, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { data: json("data") });',
        errors: 1,
      },
    ],
  },
  "prefer-table-config-array": {
    valid: [
      'import { index, pgTable, text } from "drizzle-orm/pg-core"; pgTable("users", { id: text("id") }, t => [index("i").on(t.id)]);',
      'import { pgTable, text } from "drizzle-orm/pg-core"; pgTable("users", { id: text("id") });',
      'schema.table("users", { id: text("id") }, t => [index("i").on(t.id)]);',
    ],
    invalid: [
      {
        code: 'import { index, pgTable, text } from "drizzle-orm/pg-core"; pgTable("users", { id: text("id") }, t => ({ idx: index("i").on(t.id) }));',
        errors: 1,
      },
      {
        code: 'import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"; sqliteTable("users", { id: text("id") }, t => { return { idx: index("i").on(t.id) }; });',
        errors: 1,
      },
      {
        code: 'mySchema.table("users", { id: text("id") }, t => ({ idx: index("i").on(t.id) }));',
        errors: 1,
      },
    ],
  },
  "require-distinct-on-order-by": {
    valid: [
      "db.selectDistinctOn([posts.authorId]).from(posts).orderBy(posts.authorId, desc(posts.createdAt));",
      "db.selectDistinctOn([posts.orgId, posts.authorId]).from(posts).orderBy(asc(posts.authorId), posts.orgId, desc(posts.createdAt));",
      "db.selectDistinctOn([posts.authorId]).from(posts);",
      "db.selectDistinctOn([posts.authorId]).from(posts).orderBy(...orderCols);",
    ],
    invalid: [
      {
        code: "db.selectDistinctOn([posts.authorId]).from(posts).orderBy(desc(posts.createdAt));",
        errors: 1,
      },
      {
        code: "db.selectDistinctOn([posts.orgId, posts.authorId]).from(posts).orderBy(posts.orgId, desc(posts.createdAt));",
        errors: 1,
      },
    ],
  },
  "require-explicit-on-delete": {
    valid: [
      'import { pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { userId: text("user_id").references(() => u.id, { onDelete: "cascade" }) });',
      'import { pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { userId: text("user_id").references(() => u.id, { onDelete: "set null" }) });',
      'import { pgTable, text } from "drizzle-orm/pg-core"; const fkOpts = { onDelete: "cascade" as const }; export const p = pgTable("p", { userId: text("user_id").references(() => u.id, fkOpts) });',
      "doc.references(otherDoc);",
    ],
    invalid: [
      {
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { userId: text("user_id").references(() => u.id) });',
        errors: 1,
      },
      {
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { userId: text("user_id").references(() => u.id, { onUpdate: "cascade" }) });',
        errors: 1,
      },
    ],
  },
  "require-exported-schema": {
    valid: [
      'import { pgTable, text } from "drizzle-orm/pg-core"; export const users = pgTable("users", { id: text("id") });',
      'import { pgTable, text } from "drizzle-orm/pg-core"; const users = pgTable("users", { id: text("id") }); export { users };',
      'import { pgTable, text } from "drizzle-orm/pg-core"; const users = pgTable("users", { id: text("id") }); export default users;',
      'import { pgEnum } from "drizzle-orm/pg-core"; export const roleEnum = pgEnum("role", ["admin", "user"]);',
    ],
    invalid: [
      {
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; const users = pgTable("users", { id: text("id") });',
        errors: 1,
      },
      {
        code: 'import { pgEnum } from "drizzle-orm/pg-core"; const roleEnum = pgEnum("role", ["admin", "user"]);',
        errors: 1,
      },
      {
        code: 'import { pgSchema, text } from "drizzle-orm/pg-core"; export const auth = pgSchema("auth"); const sessions = auth.table("sessions", { id: text("id") });',
        errors: 1,
      },
    ],
  },
  "require-foreign-key-index": {
    valid: [
      'import { index, pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { authorId: text("author_id").references(() => u.id, { onDelete: "cascade" }) }, t => [index("p_author_idx").on(t.authorId)]);',
      'import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"; export const p = pgTable("p", { authorId: text("author_id").references(() => u.id, { onDelete: "cascade" }) }, t => [uniqueIndex("p_author_idx").on(t.authorId, t.slug)]);',
      'import { pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { userId: text("user_id").unique().references(() => u.id, { onDelete: "cascade" }) });',
      'import { pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { userId: text("user_id").primaryKey().references(() => u.id, { onDelete: "cascade" }) });',
      'import { pgTable, primaryKey, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { userId: text("user_id").references(() => u.id, { onDelete: "cascade" }), roleId: text("role_id") }, t => [primaryKey({ columns: [t.userId, t.roleId] })]);',
      'import { mysqlTable, varchar } from "drizzle-orm/mysql-core"; export const p = mysqlTable("p", { authorId: varchar("author_id", { length: 36 }).references(() => u.id, { onDelete: "cascade" }) });',
    ],
    invalid: [
      {
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { authorId: text("author_id").references(() => u.id, { onDelete: "cascade" }) });',
        errors: 1,
      },
      {
        code: 'import { index, pgTable, text } from "drizzle-orm/pg-core"; export const p = pgTable("p", { orgId: text("org_id"), authorId: text("author_id").references(() => u.id, { onDelete: "cascade" }) }, t => [index("p_org_author_idx").on(t.orgId, t.authorId)]);',
        errors: 1,
      },
      {
        code: 'import { sqliteTable, text } from "drizzle-orm/sqlite-core"; export const p = sqliteTable("p", { authorId: text("author_id").references(() => u.id, { onDelete: "cascade" }) });',
        errors: 1,
      },
    ],
  },
  "require-returning-on-destructured-mutation": {
    valid: [
      "const [user] = await db.insert(users).values(data).returning();",
      "const [id] = await db.insert(users).values(data).$returningId();",
      "const [updated] = await tx.update(users).set({ a: 1 }).where(eq(users.id, 1)).returning();",
      "const res = await db.insert(users).values(data);",
      "const [item] = await cache.insert(data);",
    ],
    invalid: [
      { code: "const [user] = await db.insert(users).values(data);", errors: 1 },
      { code: "const [user] = await tx.update(users).set({ a: 1 }).where(eq(users.id, 1));", errors: 1 },
      { code: "const [deleted] = await db.delete(users).where(eq(users.id, 1));", errors: 1 },
      { code: "let user; [user] = await db.insert(users).values(data);", errors: 1 },
    ],
  },
  "require-timestamp-with-timezone": {
    valid: [
      'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { withTimezone: true }) });',
      'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp({ withTimezone: true }) });',
      'import { pgTable, timestamp } from "drizzle-orm/pg-core"; const tsOpts = { withTimezone: true } as const; export const u = pgTable("u", { createdAt: timestamp("created_at", tsOpts) });',
      'import { mysqlTable, timestamp } from "drizzle-orm/mysql-core"; export const u = mysqlTable("u", { createdAt: timestamp("created_at") });',
    ],
    invalid: [
      {
        code: 'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at") });',
        errors: 1,
      },
      {
        code: 'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { withTimezone: false }) });',
        errors: 1,
      },
      {
        code: 'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { mode: "string" }) });',
        errors: 1,
      },
    ],
  },
  "require-typed-custom-type": {
    valid: [
      'import { customType } from "drizzle-orm/pg-core"; export const money = customType<{ data: string; driverData: number }>({ dataType: () => "integer" });',
      'import { customType } from "drizzle-orm/pg-core"; type MoneyConfig = { data: string; driverData: number }; export const money = customType<MoneyConfig>({ dataType: () => "integer" });',
    ],
    invalid: [
      {
        code: 'import { customType } from "drizzle-orm/pg-core"; export const money = customType({ dataType: () => "integer" });',
        errors: 1,
      },
      {
        code: 'import { customType } from "drizzle-orm/pg-core"; export const money = customType<{ data: unknown }>({ dataType: () => "integer" });',
        errors: 1,
      },
      {
        code: 'import { customType } from "drizzle-orm/pg-core"; export const money = customType<{ driverData: number }>({ dataType: () => "integer" });',
        errors: 1,
      },
    ],
  },
  "require-typed-jsonb": {
    valid: [
      'import { jsonb, pgTable } from "drizzle-orm/pg-core"; interface Cfg { dark: boolean } export const u = pgTable("u", { cfg: jsonb("cfg").$type<Cfg>() });',
      'import { jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { labels: jsonb("labels").$type<Record<string, string>>() });',
      'import { json, mysqlTable } from "drizzle-orm/mysql-core"; interface Cfg { dark: boolean } export const u = mysqlTable("u", { cfg: json("cfg").$type<Cfg>() });',
    ],
    invalid: [
      {
        code: 'import { jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { cfg: jsonb("cfg") });',
        errors: 1,
      },
      {
        code: 'import { jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { cfg: jsonb("cfg").$type<Record<string, unknown>>() });',
        errors: 1,
      },
      {
        code: 'import { jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { cfg: jsonb("cfg").$type<unknown>() });',
        errors: 1,
      },
      {
        code: 'import { jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { cfg: jsonb("cfg").$type<any>() });',
        errors: 1,
      },
      {
        code: 'import { json, mysqlTable } from "drizzle-orm/mysql-core"; export const u = mysqlTable("u", { cfg: json("cfg") });',
        errors: 1,
      },
    ],
  },
  "require-typed-sql": {
    valid: [
      `import { sql } from "drizzle-orm"; db.select({ lower: sql<string>\`lower(\${users.email})\` }).from(users);`,
      `import { sql } from "drizzle-orm"; db.select({ total: sql\`count(*)\`.mapWith(Number) }).from(users);`,
      `import { sql } from "drizzle-orm"; db.select().from(users).where(sql\`\${users.age} > 18\`);`,
      `import { sql } from "drizzle-orm"; const res = await db.execute(sql\`SELECT id FROM users\`); RowSchema.parse(res.rows);`,
      `import { sql } from "drizzle-orm"; export const ping = () => db.execute(sql\`SELECT 1\`);`,
      `db.query.users.findMany({ extras: { lower: (u, { sql }) => sql<string>\`lower(\${u.email})\` } });`,
    ],
    invalid: [
      {
        code: `import { sql } from "drizzle-orm"; db.select({ lower: sql\`lower(\${users.email})\` }).from(users);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.select({ nested: { lower: sql\`lower(\${users.email})\` } }).from(users);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.select({ lower: sql<unknown>\`lower(\${users.email})\` }).from(users);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.select({ lower: sql<Record<string, unknown>>\`lower(\${users.email})\` }).from(users);`,
        errors: 1,
      },
      {
        code: `import { sql } from "drizzle-orm"; db.insert(users).values(v).returning({ lower: sql\`lower(\${users.email})\` });`,
        errors: 1,
      },
      {
        code: `db.query.users.findMany({ extras: { lower: (u, { sql }) => sql\`lower(\${u.email})\` } });`,
        errors: 1,
      },
    ],
  },
});

banTests("@ashstack/drizzle import bans", drizzle.restrictedImports!, {
  valid: [
    'import { defineRelations, defineRelationsPart } from "drizzle-orm";',
    'import { EmptyFilter } from "drizzle-orm/relations";',
    'import { createInsertSchema } from "drizzle-orm/zod";',
  ],
  invalid: [
    { code: 'import { relations } from "drizzle-orm";', errors: 1 },
    { code: 'import { relations } from "drizzle-orm/relations";', errors: 1 },
    { code: 'import { relations } from "drizzle-orm/_relations";', errors: 1 },
    { code: 'import { createInsertSchema } from "drizzle-zod";', errors: 1 },
    { code: 'import { createInsertSchema } from "drizzle-valibot";', errors: 1 },
    { code: 'import { createInsertSchema } from "drizzle-typebox";', errors: 1 },
    { code: 'import { createInsertSchema } from "drizzle-arktype";', errors: 1 },
  ],
});
