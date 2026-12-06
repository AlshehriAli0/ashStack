import core from "../packages/lint/dist/core/rules/core/index.js";
import drizzle from "../packages/lint/dist/core/rules/drizzle/index.js";
import effectTs from "../packages/lint/dist/core/rules/effect-ts/index.js";
import zod from "../packages/lint/dist/core/rules/zod/index.js";
import reactNative from "../packages/lint/dist/react-native/rules/react-native/index.js";
import reanimated from "../packages/lint/dist/react-native/rules/reanimated/index.js";
import unistyles from "../packages/lint/dist/react-native/rules/unistyles/index.js";
import query from "../packages/lint/dist/react/rules/query/index.js";
import react from "../packages/lint/dist/react/rules/react/index.js";
import tailwind from "../packages/lint/dist/react/rules/tailwind/index.js";
import { moduleTests } from "./harness.js";

moduleTests(core, {
  "no-comments": {
    valid: [],
    invalid: [
      {
        name: "removes consecutive standalone comment lines in one pass",
        code: "// line 1\n// line 2\n// line 3\nexport const x = 1;\n",
        errors: 3,
        fixed: "export const x = 1;\n",
      },
      {
        name: "removes standalone line comment and its newline",
        code: "  // remove me\n  const x = 1;\n",
        errors: 1,
        fixed: "  const x = 1;\n",
      },
      {
        name: "removes trailing comment and preceding spaces while preserving newline",
        code: "const x = 1; // trailing\nconst y = 2;\n",
        errors: 1,
        fixed: "const x = 1;\nconst y = 2;\n",
      },
      {
        name: "removes standalone comment at EOF cleanly",
        code: "const x = 1;\n// eof comment",
        errors: 1,
        fixed: "const x = 1;",
      },
      {
        name: "removes inline block comment without leaving double spaces",
        code: "export const f = (x: number) => /* note */ x + 1;\n",
        errors: 1,
        fixed: "export const f = (x: number) => x + 1;\n",
      },
      {
        name: "inserts space to prevent token gluing on adjacent identifiers",
        code: "export const f = () => { return/* c */foo; };\n",
        errors: 1,
        fixed: "export const f = () => { return foo; };\n",
      },
      {
        name: "preserves newline on inline multiline block comment for ASI safety",
        code: "export const f = () => { return /*\n*/foo; };\n",
        errors: 1,
        fixed: "export const f = () => { return \nfoo; };\n",
      },
      {
        name: "removes whole JSXEmptyExpression container for JSX comment",
        code: "export const A = () => (\n  <div>\n    {/* heading */}\n    <span>hi</span>\n  </div>\n);\n",
        errors: 1,
        fixed: "export const A = () => (\n  <div>\n    <span>hi</span>\n  </div>\n);\n",
      },
      {
        name: "keeps braces intact for empty object literal with comment",
        code: "export const obj = { /* empty */ };\n",
        errors: 1,
        fixed: "export const obj = {};\n",
      },
      {
        name: "preserves directive while deleting adjacent prose comment",
        code: "// oxlint-disable-next-line no-unused-vars\n// prose to delete\nconst x = 1;\n",
        errors: 1,
        fixed: "// oxlint-disable-next-line no-unused-vars\nconst x = 1;\n",
      },
      {
        name: "does not auto-delete shape-violating what: marker when escapeHatch is true",
        code: "// what: short\nconst x = 1;\n",
        errors: 1,
        fixed: "// what: short\nconst x = 1;\n",
      },
    ],
  },
});

moduleTests(drizzle, {
  "prefer-table-config-array": {
    valid: [],
    invalid: [
      {
        name: "rewrites concise parenthesized object return to array",
        code: 'import { index, pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id") }, t => ({ idx: index("i").on(t.id) }));',
        errors: 1,
        fixed:
          'import { index, pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id") }, t => [index("i").on(t.id)]);',
      },
      {
        name: "rewrites block return object to array",
        code: 'import { index, pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id") }, t => { return { a: index("a").on(t.id), b: index("b").on(t.id) }; });',
        errors: 1,
        fixed:
          'import { index, pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { id: text("id") }, t => { return [index("a").on(t.id), index("b").on(t.id)]; });',
      },
    ],
  },
  "no-outer-db-in-transaction": {
    valid: [],
    invalid: [
      {
        name: "rewrites outer db to tx handle",
        code: "db.transaction(async tx => { await db.insert(users).values(data); });",
        errors: 1,
        fixed: "db.transaction(async tx => { await tx.insert(users).values(data); });",
      },
      {
        name: "rewrites outer ctx.db.query to tx.query",
        code: "ctx.db.transaction(async tx => { await ctx.db.query.users.findMany(); });",
        errors: 1,
        fixed: "ctx.db.transaction(async tx => { await tx.query.users.findMany(); });",
      },
    ],
  },
  "no-unmapped-sql-aggregate": {
    valid: [],
    invalid: [
      {
        name: "appends .mapWith(Number)",
        code: 'import { sql } from "drizzle-orm"; db.select({ total: sql<number>`count(*)` }).from(users);',
        errors: 1,
        fixed:
          'import { sql } from "drizzle-orm"; db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(users);',
      },
    ],
  },
  "require-timestamp-with-timezone": {
    valid: [],
    invalid: [
      {
        name: "adds options object to timestamp(name)",
        code: 'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at") });',
        errors: 1,
        fixed:
          'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { withTimezone: true }) });',
      },
      {
        name: "flips withTimezone: false to true",
        code: 'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { withTimezone: false }) });',
        errors: 1,
        fixed:
          'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { withTimezone: true }) });',
      },
      {
        name: "appends withTimezone: true to existing options object",
        code: 'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { mode: "string" }) });',
        errors: 1,
        fixed:
          'import { pgTable, timestamp } from "drizzle-orm/pg-core"; export const u = pgTable("u", { createdAt: timestamp("created_at", { mode: "string", withTimezone: true }) });',
      },
    ],
  },
  "prefer-jsonb-over-json": {
    valid: [],
    invalid: [
      {
        name: "replaces sole json import and call with jsonb",
        code: 'import { json, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { data: json("data") });',
        errors: 1,
        fixed:
          'import { jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { data: jsonb("data") });',
      },
      {
        name: "reuses existing jsonb import",
        code: 'import { json, jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { a: jsonb("a"), b: json("b") });',
        errors: 1,
        fixed:
          'import { json, jsonb, pgTable } from "drizzle-orm/pg-core"; export const u = pgTable("u", { a: jsonb("a"), b: jsonb("b") });',
      },
    ],
  },
  "no-unbounded-varchar": {
    valid: [],
    invalid: [
      {
        name: "replaces unbounded varchar with text and updates import",
        code: 'import { pgTable, varchar } from "drizzle-orm/pg-core"; export const u = pgTable("u", { name: varchar("name") });',
        errors: 1,
        fixed:
          'import { pgTable, text } from "drizzle-orm/pg-core"; export const u = pgTable("u", { name: text("name") });',
      },
    ],
  },
  "require-exported-schema": {
    valid: [],
    invalid: [
      {
        name: "adds export keyword to top-level table",
        code: 'import { pgTable, text } from "drizzle-orm/pg-core"; const users = pgTable("users", { id: text("id") });',
        errors: 1,
        fixed:
          'import { pgTable, text } from "drizzle-orm/pg-core"; export const users = pgTable("users", { id: text("id") });',
      },
    ],
  },
  "no-deprecated-kit-config": {
    valid: [],
    invalid: [
      {
        name: "removes strict: true",
        code: 'import { defineConfig } from "drizzle-kit";\nexport default defineConfig({\n  dialect: "postgresql",\n  strict: true,\n});\n',
        errors: 1,
        fixed:
          'import { defineConfig } from "drizzle-kit";\nexport default defineConfig({\n  dialect: "postgresql",\n});\n',
      },
      {
        name: "rewrites legacy driver and connectionString",
        code: 'import { defineConfig } from "drizzle-kit"; export default defineConfig({ driver: "pg", dbCredentials: { connectionString: process.env.DATABASE_URL! } });',
        errors: 2,
        fixed:
          'import { defineConfig } from "drizzle-kit"; export default defineConfig({ dialect: "postgresql", dbCredentials: { url: process.env.DATABASE_URL! } });',
      },
    ],
  },
  "no-mismatched-migrator-import": {
    valid: [],
    invalid: [
      {
        name: "rewrites migrator subpath to match single driver import",
        code: 'import { drizzle } from "drizzle-orm/node-postgres"; import { migrate } from "drizzle-orm/postgres-js/migrator";',
        errors: 1,
        fixed:
          'import { drizzle } from "drizzle-orm/node-postgres"; import { migrate } from "drizzle-orm/node-postgres/migrator";',
      },
    ],
  },
  "require-returning-on-destructured-mutation": {
    valid: [],
    invalid: [
      {
        name: "appends .returning() on destructured insert",
        code: "const [user] = await db.insert(users).values(data);",
        errors: 1,
        fixed: "const [user] = await db.insert(users).values(data).returning();",
      },
    ],
  },
  "no-raw-sql-interpolation": {
    valid: [],
    invalid: [
      {
        name: "unwraps exact single quotes around sql interpolation",
        code: `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT * FROM users WHERE name = '\${x}'\`;`,
        errors: 1,
        fixed: `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT * FROM users WHERE name = \${x}\`;`,
      },
      {
        name: "does not autofix LIKE wildcard interpolation where unquoting would be invalid SQL",
        code: `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT * FROM users WHERE name LIKE '%\${x}%'\`;`,
        errors: 1,
        fixed: `import { sql } from "drizzle-orm"; export const q = (x: string) => sql\`SELECT * FROM users WHERE name LIKE '%\${x}%'\`;`,
      },
    ],
  },
});

moduleTests(zod, {
  "prefer-enum": {
    valid: [],
    invalid: [
      {
        name: "rewrites z.nativeEnum to z.enum",
        code: "export const s = z.nativeEnum(Status);",
        errors: 1,
        fixed: "export const s = z.enum(Status);",
      },
      {
        name: "rewrites z.union of z.literal strings to z.enum",
        code: 'export const s = z.union([z.literal("a"), z.literal("b")]);',
        errors: 1,
        fixed: 'export const s = z.enum(["a", "b"]);',
      },
      {
        name: "skips autofix when .options is accessed on z.union",
        code: 'export const opts = z.union([z.literal("a"), z.literal("b")]).options;',
        errors: 1,
        fixed: 'export const opts = z.union([z.literal("a"), z.literal("b")]).options;',
      },
    ],
  },
});

moduleTests(effectTs, {
  "forward-fetch-signal": {
    valid: [],
    invalid: [
      {
        name: "adds signal param and fetch options",
        code: 'import { Effect } from "effect"; export const run = Effect.tryPromise(() => fetch("/api"));',
        errors: 1,
        fixed:
          'import { Effect } from "effect"; export const run = Effect.tryPromise((signal) => fetch("/api", { signal }));',
      },
      {
        name: "appends signal to existing fetch options using renamed param",
        code: 'import { Effect } from "effect"; export const run = Effect.promise((sig) => fetch("/api", { method: "POST" }));',
        errors: 1,
        fixed:
          'import { Effect } from "effect"; export const run = Effect.promise((sig) => fetch("/api", { method: "POST", signal: sig }));',
      },
    ],
  },
});

moduleTests(react, {
  "no-context-provider": {
    valid: [],
    invalid: [
      {
        name: "rewrites both opening and closing Context.Provider tags",
        code: 'import { createContext } from "react"; const Theme = createContext("light"); export const A = () => <Theme.Provider value="dark"><span /></Theme.Provider>;',
        errors: 1,
        fixed:
          'import { createContext } from "react"; const Theme = createContext("light"); export const A = () => <Theme value="dark"><span /></Theme>;',
      },
    ],
  },
});

moduleTests(query, {
  "no-deprecated-filters": {
    valid: [],
    invalid: [
      {
        name: "wraps array key in filter object",
        code: 'client.invalidateQueries(["todos", id]);',
        errors: 1,
        fixed: 'client.invalidateQueries({ queryKey: ["todos", id] });',
      },
      {
        name: "wraps string key in filter object",
        code: 'client.invalidateQueries("todos");',
        errors: 1,
        fixed: 'client.invalidateQueries({ queryKey: ["todos"] });',
      },
    ],
  },
  "next-page-param-undefined": {
    valid: [],
    invalid: [
      {
        name: "rewrites concise arrow null to undefined",
        code: "const options = { getNextPageParam: () => null };",
        errors: 1,
        fixed: "const options = { getNextPageParam: () => undefined };",
      },
      {
        name: "rewrites return null to return undefined",
        code: "const options = { getNextPageParam: last => { if (last.done) return null; return last.next; } };",
        errors: 1,
        fixed: "const options = { getNextPageParam: last => { if (last.done) return undefined; return last.next; } };",
      },
      {
        name: "skips autofix when explicit TS return type annotation is present",
        code: "const options = { getNextPageParam: (): string | null => null };",
        errors: 1,
        fixed: "const options = { getNextPageParam: (): string | null => null };",
      },
    ],
  },
});

moduleTests(tailwind, {
  "prefer-dir-variant": {
    valid: [],
    invalid: [
      {
        name: "rewrites arbitrary dir variants to rtl: / ltr:",
        code: 'export const A = () => <div className="[&:dir(rtl)]:rotate-180 [&:is(:dir(ltr))]:ps-4" />;',
        errors: 2,
        fixed: 'export const A = () => <div className="rtl:rotate-180 ltr:ps-4" />;',
      },
    ],
  },
  "use-logical-classes": {
    valid: [],
    invalid: [
      {
        name: "rewrites physical utilities preserving variants and modifiers",
        code: 'export const A = () => <div className="ml-2 md:-mr-4 !pl-3 text-left rounded-tl-lg border-r" />;',
        errors: 1,
        fixed: 'export const A = () => <div className="ms-2 md:-me-4 !ps-3 text-start rounded-ss-lg border-e" />;',
      },
      {
        name: "does not autofix rtl:/ltr: prefixed physical utilities",
        code: 'export const A = () => <div className="rtl:ml-2" />;',
        errors: 1,
        fixed: 'export const A = () => <div className="rtl:ml-2" />;',
      },
      {
        name: "does not autofix non-class comparison string inside className expression",
        code: 'export const A = (side: string) => <div className={side === "left-bar" ? "ms-2" : "me-2"} />;',
        errors: 1,
        fixed: 'export const A = (side: string) => <div className={side === "left-bar" ? "ms-2" : "me-2"} />;',
      },
    ],
  },
});

moduleTests(reactNative, {
  "no-leaked-render": {
    valid: [],
    invalid: [
      {
        name: "rewrites leaked && guard to ternary ending in null",
        code: "export const A = ({ items }: { items: string[] }) => <View>{items.length && <Badge />}</View>;",
        errors: 1,
        fixed: "export const A = ({ items }: { items: string[] }) => <View>{items.length ? <Badge /> : null}</View>;",
      },
      {
        name: "preserves parenthesized RHS cleanly",
        code: "export const A = ({ items }: { items: string[] }) => <View>{items.length && (<Badge />)}</View>;",
        errors: 1,
        fixed: "export const A = ({ items }: { items: string[] }) => <View>{items.length ? (<Badge />) : null}</View>;",
      },
      {
        name: "skips autofix inside <Text> element",
        code: 'export const A = ({ items }: { items: string[] }) => <Text>{items.length && "items"}</Text>;',
        errors: 1,
        fixed: 'export const A = ({ items }: { items: string[] }) => <Text>{items.length && "items"}</Text>;',
      },
    ],
  },
});

moduleTests(reanimated, {
  "no-shared-value-dot-value": {
    valid: [],
    invalid: [
      {
        name: "auto-fixes read and statement-level write/compound",
        code: "const x = useSharedValue(0); const y = x.value; x.value = 1; x.value += 2;",
        errors: 3,
        fixed: "const x = useSharedValue(0); const y = x.get(); x.set(1); x.set(x.get() + (2));",
      },
      {
        name: "does not auto-fix expression-position write or function RHS",
        code: "const x = useSharedValue<unknown>(0); const r = (x.value = 1); x.value = () => 2;",
        errors: 2,
        fixed: "const x = useSharedValue<unknown>(0); const r = (x.value = 1); x.value = () => 2;",
      },
    ],
  },
  "prefer-lazy-shared-value-initializer": {
    valid: [],
    invalid: [
      {
        name: "wraps eager initializer imported from react-native-reanimated",
        code: 'import { useSharedValue } from "react-native-reanimated"; export const x = useSharedValue(compute(1));',
        errors: 1,
        fixed:
          'import { useSharedValue } from "react-native-reanimated"; export const x = useSharedValue(() => compute(1));',
      },
      {
        name: "does not wrap hook call in lazy initializer",
        code: 'import { useSharedValue } from "react-native-reanimated"; export const x = useSharedValue(useInitial());',
        errors: 1,
        fixed:
          'import { useSharedValue } from "react-native-reanimated"; export const x = useSharedValue(useInitial());',
      },
    ],
  },
});

moduleTests(unistyles, {
  "in-sheet": {
    valid: [],
    invalid: [
      {
        name: "rewrites logical spacing and direct literal as const in Unistyles StyleSheet",
        code: 'import { StyleSheet } from "react-native-unistyles"; const paddingLeft = 8; export const s = StyleSheet.create({ box: { paddingLeft, marginRight: 4, flexDirection: "row" as const } });',
        errors: 3,
        fixed:
          'import { StyleSheet } from "react-native-unistyles"; const paddingLeft = 8; export const s = StyleSheet.create({ box: { paddingStart: paddingLeft, marginEnd: 4, flexDirection: "row" } });',
      },
    ],
  },
});
