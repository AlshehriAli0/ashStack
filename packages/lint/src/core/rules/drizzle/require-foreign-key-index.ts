import {
  gate,
  isFunctionNode,
  memberProp,
  problem,
  propertyKeyName,
  propertyValue,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isPgCoreSource, isSqliteCoreSource, resolveImport } from "./shared.js";

const FK_INDEX_TABLES = new Set(["pgTable", "sqliteTable"]);
const INDEX_BUILDERS = new Set(["index", "uniqueIndex", "unique"]);
const COLUMN_MODIFIERS = new Set(["asc", "desc", "nullsFirst", "nullsLast", "op"]);

const isPgOrSqliteTable = (context: RuleContext, callee: AstNode | undefined): boolean => {
  if (!callee) return false;
  const origin = resolveImport(context, callee);
  if (origin) {
    return (isPgCoreSource(origin.source) || isSqliteCoreSource(origin.source)) && FK_INDEX_TABLES.has(origin.imported);
  }
  if (callee.type === "MemberExpression" && memberProp(callee) === "table") {
    return gate(context, "drizzle-orm/pg-core", "drizzle-orm/sqlite-core");
  }
  return false;
};

const extractColumnsObject = (raw: AstNode | undefined): Extract<AstNode, { type: "ObjectExpression" }> | null => {
  const node = unwrapExpr(raw);
  if (!node) return null;
  if (node.type === "ObjectExpression") return node;
  if (!isFunctionNode(node)) return null;
  if (node.body.type !== "BlockStatement") {
    const body = unwrapExpr(node.body);
    return body?.type === "ObjectExpression" ? body : null;
  }
  for (const stmt of node.body.body) {
    if (stmt.type !== "ReturnStatement") continue;
    const arg = unwrapExpr(stmt.argument);
    if (arg?.type === "ObjectExpression") return arg;
  }
  return null;
};

const analyzeColumnBuilder = (raw: AstNode): { hasRef: boolean; selfIndexed: boolean } => {
  let hasRef = false;
  let selfIndexed = false;
  let current = unwrapExpr(raw);
  while (current?.type === "CallExpression") {
    const callee = unwrapExpr(current.callee);
    if (callee?.type !== "MemberExpression") break;
    const method = memberProp(callee);
    if (method === "references") hasRef = true;
    if (method === "primaryKey" || method === "unique") selfIndexed = true;
    current = unwrapExpr(callee.object);
  }
  return { hasRef, selfIndexed };
};

const extractColumnRef = (raw: AstNode | null | undefined, tableParam: string): string | null => {
  let current = unwrapExpr(raw);
  while (current?.type === "CallExpression") {
    const callee = unwrapExpr(current.callee);
    if (callee?.type === "MemberExpression" && COLUMN_MODIFIERS.has(memberProp(callee))) {
      current = unwrapExpr(callee.object);
      continue;
    }
    if (callee?.type === "Identifier" && COLUMN_MODIFIERS.has(callee.name) && current.arguments[0]) {
      current = unwrapExpr(current.arguments[0]);
      continue;
    }
    break;
  }
  if (current?.type !== "MemberExpression") return null;
  const obj = unwrapExpr(current.object);
  if (obj?.type !== "Identifier" || obj.name !== tableParam) return null;
  const prop = memberProp(current);
  return prop === "" ? null : prop;
};

const rootBuilderName = (raw: AstNode): string => {
  let current = unwrapExpr(raw);
  while (current?.type === "CallExpression") {
    const callee = unwrapExpr(current.callee);
    if (callee?.type === "Identifier") return callee.name;
    if (callee?.type !== "MemberExpression") return "";
    if (callee.object.type === "CallExpression") {
      current = callee.object;
      continue;
    }
    return memberProp(callee);
  }
  return "";
};

const extractConfigArray = (
  fn: Extract<AstNode, { type: "FunctionDeclaration" | "FunctionExpression" | "ArrowFunctionExpression" }>
): Extract<AstNode, { type: "ArrayExpression" }> | null => {
  if (fn.body.type === "BlockStatement") {
    for (const stmt of fn.body.body) {
      if (stmt.type !== "ReturnStatement") continue;
      const arg = unwrapExpr(stmt.argument);
      if (arg?.type === "ArrayExpression") return arg;
    }
    return null;
  }
  const body = unwrapExpr(fn.body);
  return body?.type === "ArrayExpression" ? body : null;
};

const extractLeadingFromIndexCall = (
  expr: Extract<AstNode, { type: "CallExpression" }>,
  tableParam: string
): string | null => {
  const root = rootBuilderName(expr);
  if (root === "primaryKey") {
    const cols = unwrapExpr(propertyValue(unwrapExpr(expr.arguments[0]), "columns"));
    return cols?.type === "ArrayExpression" ? extractColumnRef(cols.elements[0], tableParam) : null;
  }
  if (!INDEX_BUILDERS.has(root)) return null;
  let current: AstNode | undefined = expr;
  while (current?.type === "CallExpression") {
    const callee = unwrapExpr(current.callee);
    if (callee?.type !== "MemberExpression") break;
    const method = memberProp(callee);
    if (method === "on") return extractColumnRef(current.arguments[0], tableParam);
    if (method === "using") return extractColumnRef(current.arguments[1], tableParam);
    current = unwrapExpr(callee.object);
  }
  return null;
};

const collectIndexedLeadingColumns = (configFn: AstNode | undefined): Set<string> => {
  const indexed = new Set<string>();
  const fn = unwrapExpr(configFn);
  if (!isFunctionNode(fn)) return indexed;
  const param = fn.params[0];
  if (param?.type !== "Identifier") return indexed;
  const arrayNode = extractConfigArray(fn);
  if (!arrayNode) return indexed;

  for (const item of arrayNode.elements) {
    const expr = unwrapExpr(item);
    if (expr?.type !== "CallExpression") continue;
    const col = extractLeadingFromIndexCall(expr, param.name);
    if (col) indexed.add(col);
  }
  return indexed;
};

export const requireForeignKeyIndex: Rule = problem(
  "Require foreign key columns (`.references(...)`) in PostgreSQL and SQLite tables to be covered by an index, `.unique()`, or primary key.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, ".references(") && gate(context, "pgTable", "sqliteTable", ".table(");
        },
        CallExpression(node) {
          if (node.arguments.length < 2 || !isPgOrSqliteTable(context, unwrapExpr(node.callee))) return;
          const colsObj = extractColumnsObject(node.arguments[1]);
          if (!colsObj) return;

          const fkCols: { name: string; node: AstNode }[] = [];
          for (const prop of colsObj.properties) {
            if (prop.type !== "Property") continue;
            const name = propertyKeyName(prop);
            if (name === "") continue;
            const { hasRef, selfIndexed } = analyzeColumnBuilder(prop.value);
            if (hasRef && !selfIndexed) fkCols.push({ name, node: prop });
          }
          if (fkCols.length === 0) return;

          const indexed = collectIndexedLeadingColumns(node.arguments[2]);
          for (const { name, node: propNode } of fkCols) {
            if (indexed.has(name)) continue;
            context.report({
              node: propNode,
              message: `Foreign key column \`${name}\` has no index. PostgreSQL and SQLite do not auto-index foreign keys — add \`index(...).on(table.${name})\` in the table config array (or \`.unique()\` if 1:1).`,
            });
          }
        },
      };
    },
  }
);
