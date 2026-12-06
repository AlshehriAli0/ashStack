import {
  bindingOf,
  calleeName,
  gate,
  isFunctionNode,
  isShadowed,
  memberProp,
  optionsOf,
  problem,
  typeRefName,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext, Variable } from "../../../lib/types.js";

export interface DrizzleWhereOptions {
  drizzleObjectName?: string | string[];
}

export const DEFAULT_OBJECTS = ["db", "tx"];

const TX_TYPE_NAMES = new Set([
  "Transaction",
  "PgTransaction",
  "MySqlTransaction",
  "SQLiteTransaction",
  "SQLiteAsyncTransaction",
  "SQLiteSyncTransaction",
  "NeonHttpTransaction",
  "NodePgTransaction",
  "PostgresJsTransaction",
  "LibSQLTransaction",
]);

const TABLE_CREATORS = new Set(["pgTable", "mysqlTable", "sqliteTable", "singlestoreTable", "mssqlTable"]);
const RQB_FIND_METHODS = new Set(["findMany", "findFirst"]);
const FILTER_COMBINATORS = new Set(["and", "or"]);

const DRIZZLE_CORE_RE = /^drizzle-orm\/(?:pg|mysql|sqlite|singlestore|mssql)-core(?:\/|$)/;
const PG_CORE_RE = /^drizzle-orm\/pg-core(?:\/|$)/;
const SQLITE_CORE_RE = /^drizzle-orm\/sqlite-core(?:\/|$)/;

export interface ImportOrigin {
  source: string;
  imported: string;
}

/** Resolve an identifier or namespace member (`pg.serial`) to its import source and exported name. */
export const resolveImport = (context: RuleContext, raw: AstNode | null | undefined): ImportOrigin | null => {
  const node = unwrapExpr(raw);
  if (!node) return null;
  if (node.type === "Identifier") {
    const def = bindingOf(context, node)?.defs[0];
    if (def?.type !== "ImportBinding") return null;
    const decl = def.node.parent;
    if (decl?.type !== "ImportDeclaration") return null;
    if (def.node.type !== "ImportSpecifier" || def.node.imported.type !== "Identifier") return null;
    return { source: decl.source.value, imported: def.node.imported.name };
  }
  if (node.type !== "MemberExpression") return null;
  const imported = memberProp(node);
  if (imported === "") return null;
  const obj = unwrapExpr(node.object);
  if (obj?.type !== "Identifier") return null;
  const def = bindingOf(context, obj)?.defs[0];
  if (def?.type !== "ImportBinding" || def.node.type !== "ImportNamespaceSpecifier") return null;
  const decl = def.node.parent;
  return decl.type === "ImportDeclaration" ? { source: decl.source.value, imported } : null;
};

export const isPgCoreSource = (source: string): boolean => PG_CORE_RE.test(source);
export const isSqliteCoreSource = (source: string): boolean => SQLITE_CORE_RE.test(source);
export const isDrizzleCoreSource = (source: string): boolean => DRIZZLE_CORE_RE.test(source);

export const isDrizzleSql = (context: RuleContext, raw: AstNode | null | undefined): boolean => {
  const node = unwrapExpr(raw);
  if (node?.type !== "Identifier") return false;
  const def = bindingOf(context, node)?.defs[0];
  if (!def) return node.name === "sql";
  if (def.type === "Parameter" && node.name === "sql") {
    return def.name.parent.type === "Property" && isFunctionNode(def.node);
  }
  if (def.type !== "ImportBinding") return false;
  const decl = def.node.parent;
  if (decl?.type !== "ImportDeclaration") return false;
  return decl.source.value === "drizzle-orm" || decl.source.value.startsWith("drizzle-orm/");
};

export const isTableCall = (callee: AstNode | undefined): boolean => {
  if (!callee) return false;
  if (callee.type === "Identifier") return TABLE_CREATORS.has(callee.name);
  if (callee.type !== "MemberExpression") return false;
  const prop = memberProp(callee);
  return prop === "table" || TABLE_CREATORS.has(prop);
};

export const isQueryFindCall = (callee: AstNode | undefined): boolean => {
  if (callee?.type !== "MemberExpression" || !RQB_FIND_METHODS.has(memberProp(callee))) return false;
  const tableExpr = unwrapExpr(callee.object);
  if (tableExpr?.type !== "MemberExpression") return false;
  const queryExpr = unwrapExpr(tableExpr.object);
  return queryExpr?.type === "MemberExpression" && memberProp(queryExpr) === "query";
};

export const isExplicitUndefined = (context: RuleContext, raw: AstNode | null | undefined): boolean => {
  const node = unwrapExpr(raw);
  if (!node) return false;
  if (node.type === "Identifier" && node.name === "undefined" && !isShadowed(context, node)) return true;
  return node.type === "UnaryExpression" && node.operator === "void";
};

/** Whether a TypeScript type node is untyped or overly loose (`any`, `unknown`, `object`, `{}`, `Record<..., unknown>`). */
export const isLooseTypeNode = (raw: AstNode | null | undefined): boolean => {
  if (!raw) return true;
  if (raw.type === "TSParenthesizedType") return isLooseTypeNode(raw.typeAnnotation);
  if (raw.type === "TSAnyKeyword" || raw.type === "TSUnknownKeyword" || raw.type === "TSObjectKeyword") return true;
  if (raw.type === "TSArrayType") return isLooseTypeNode(raw.elementType);
  if (raw.type === "TSTypeLiteral") {
    if (raw.members.length === 0) return true;
    return raw.members.every(
      member => member.type === "TSIndexSignature" && isLooseTypeNode(member.typeAnnotation.typeAnnotation)
    );
  }
  if (raw.type !== "TSTypeReference") return false;
  const name = typeRefName(raw);
  const params = raw.typeArguments?.params ?? [];
  if (name === "Object") return true;
  if (name === "Record") return params.length < 2 || isLooseTypeNode(params[1]);
  if (name === "Array" || name === "ReadonlyArray") return params.length === 0 || isLooseTypeNode(params[0]);
  return false;
};

export const isTransactionParam = (
  def: Variable["defs"][number] | undefined,
  wrappers?: ReadonlySet<string>
): boolean => {
  if (def?.type !== "Parameter" || !isFunctionNode(def.node)) return false;
  const first = def.node.params[0];
  const isFirst = first === def.name || (first?.type === "AssignmentPattern" && first.left === def.name);
  if (!isFirst) return false;
  const { parent } = def.node;
  if (parent.type !== "CallExpression") return false;
  const callee = unwrapExpr(parent.callee);
  if (callee?.type === "MemberExpression" && memberProp(callee) === "transaction") {
    return parent.arguments[0] === def.node;
  }
  return (
    callee?.type === "Identifier" && !!wrappers?.has(callee.name) && parent.arguments.some(arg => arg === def.node)
  );
};

export const isTransactionType = (node: AstNode | null | undefined): boolean => TX_TYPE_NAMES.has(typeRefName(node));

export const configuredNames = (context: RuleContext): Set<string> => {
  const { drizzleObjectName } = optionsOf<DrizzleWhereOptions>(context, {});
  if (typeof drizzleObjectName === "string") return new Set([drizzleObjectName]);
  if (Array.isArray(drizzleObjectName)) return new Set(drizzleObjectName);
  return new Set(DEFAULT_OBJECTS);
};

export const isDrizzleTarget = (context: RuleContext, node: AstNode, names: ReadonlySet<string>): boolean => {
  const target = unwrapExpr(node);
  if (target?.type === "MemberExpression") return names.has(memberProp(target));
  if (target?.type !== "Identifier") return false;
  if (names.has(target.name)) return true;
  const variable = bindingOf(context, target);
  if (!variable || variable.defs.length !== 1) return false;
  const [def] = variable.defs;
  return isTransactionParam(def) || isTransactionType(def?.name.typeAnnotation);
};

/** Walk outward along a fluent method call chain starting from `rootCall`, returning each chained `{ method, call }`. */
export const walkFluentChain = (
  rootCall: AstNode
): { method: string; call: Extract<AstNode, { type: "CallExpression" }> }[] => {
  const calls: { method: string; call: Extract<AstNode, { type: "CallExpression" }> }[] = [];
  let current: AstNode = rootCall;
  for (let parent: AstNode | null = current.parent; parent; parent = current.parent) {
    if (parent.type === "ChainExpression" || parent.type === "ParenthesizedExpression") {
      current = parent;
      continue;
    }
    if (parent.type !== "MemberExpression" || parent.object !== current) break;
    const outer = parent.parent;
    if (outer.type !== "CallExpression" || outer.callee !== parent) break;
    calls.push({ method: memberProp(parent), call: outer });
    current = outer;
  }
  return calls;
};

const isVacuousCombinator = (context: RuleContext, call: Extract<AstNode, { type: "CallExpression" }>): boolean => {
  if (!FILTER_COMBINATORS.has(calleeName(call))) return false;
  if (call.arguments.length === 0) return true;
  return call.arguments.every(arg => arg.type !== "SpreadElement" && isPossiblyUndefinedWhere(context, arg));
};

const isPossiblyUndefinedWhere = (context: RuleContext, raw: AstNode | undefined): boolean => {
  const node = unwrapExpr(raw);
  if (!node || isExplicitUndefined(context, node)) return true;
  if (node.type === "ConditionalExpression") {
    return isPossiblyUndefinedWhere(context, node.consequent) || isPossiblyUndefinedWhere(context, node.alternate);
  }
  if (node.type === "LogicalExpression" && node.operator === "&&") return true;
  return node.type === "CallExpression" ? isVacuousCombinator(context, node) : false;
};

/** Whether a `.delete(...)` / `.update(...)` call chain includes a non-vacuous `.where(...)` clause. */
const findWhereCall = (call: AstNode): Extract<AstNode, { type: "CallExpression" }> | null => {
  for (const step of walkFluentChain(call)) {
    if (step.method === "where") return step.call;
  }
  return null;
};

export const createEnforceWhereRule = (method: "delete" | "update", description: string, message: string): Rule =>
  problem(description, {
    meta: {
      schema: [
        {
          type: "object",
          properties: {
            drizzleObjectName: {
              default: DEFAULT_OBJECTS,
              description:
                "Database/transaction identifier name(s) to check (plus any `.transaction(tx => ...)` callback parameter).",
              anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
            },
          },
          additionalProperties: false,
        },
      ],
    },
    createOnce(context) {
      let names = new Set<string>(DEFAULT_OBJECTS);
      return {
        before() {
          if (!gate(context, method)) return false;
          names = configuredNames(context);
          return true;
        },
        CallExpression(node) {
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression" || memberProp(callee) !== method) return;
          if (!isDrizzleTarget(context, callee.object, names)) return;
          const whereCall = findWhereCall(node);
          if (!whereCall) {
            context.report({ node, message });
            return;
          }
          const [arg] = whereCall.arguments;
          if (
            whereCall.arguments.length === 0 ||
            (arg?.type !== "SpreadElement" && isPossiblyUndefinedWhere(context, arg))
          ) {
            context.report({
              node: whereCall,
              message: `Do not pass an empty or potentially \`undefined\` predicate to \`.${method}(...).where(...)\` — Drizzle omits the \`WHERE\` clause when the predicate resolves to \`undefined\`, affecting every row.`,
            });
          }
        },
      };
    },
  });
