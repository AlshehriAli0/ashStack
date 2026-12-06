import { gate, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isDrizzleCoreSource, resolveImport } from "./shared.js";

const SCHEMA_CREATORS = new Set([
  "pgTable",
  "mysqlTable",
  "sqliteTable",
  "singlestoreTable",
  "mssqlTable",
  "pgEnum",
  "pgView",
  "pgMaterializedView",
  "mysqlView",
  "sqliteView",
  "singlestoreView",
  "mssqlView",
  "pgSchema",
  "mysqlSchema",
  "mssqlSchema",
]);

const SCHEMA_MEMBER_CREATORS = new Set(["table", "enum", "view", "materializedView"]);

const isSchemaCreatorCall = (
  context: RuleContext,
  raw: AstNode | null | undefined,
  schemaVars: ReadonlySet<string>
): boolean => {
  const node = unwrapExpr(raw);
  if (node?.type !== "CallExpression") return false;
  const callee = unwrapExpr(node.callee);
  if (!callee) return false;
  const origin = resolveImport(context, callee);
  if (origin) return isDrizzleCoreSource(origin.source) && SCHEMA_CREATORS.has(origin.imported);
  if (callee.type === "MemberExpression" && SCHEMA_MEMBER_CREATORS.has(memberProp(callee))) {
    const obj = unwrapExpr(callee.object);
    return obj?.type === "Identifier" && schemaVars.has(obj.name);
  }
  return false;
};

const isSchemaNamespaceCall = (context: RuleContext, raw: AstNode | null | undefined): boolean => {
  const node = unwrapExpr(raw);
  if (node?.type !== "CallExpression") return false;
  const origin = resolveImport(context, node.callee);
  return !!origin && isDrizzleCoreSource(origin.source) && origin.imported.endsWith("Schema");
};

const collectExportedNames = (
  context: RuleContext,
  stmt: Extract<AstNode, { type: "ExportNamedDeclaration" }>,
  exportedNames: Set<string>,
  schemaVars: Set<string>
): void => {
  if (stmt.declaration?.type === "VariableDeclaration") {
    for (const decl of stmt.declaration.declarations) {
      if (decl.id.type !== "Identifier") continue;
      exportedNames.add(decl.id.name);
      if (isSchemaNamespaceCall(context, decl.init)) schemaVars.add(decl.id.name);
    }
  }
  for (const spec of stmt.specifiers) {
    if (spec.local.type === "Identifier") exportedNames.add(spec.local.name);
  }
};

const collectLocalCandidates = (
  context: RuleContext,
  stmt: Extract<AstNode, { type: "VariableDeclaration" }>,
  schemaVars: Set<string>,
  candidates: { name: string; node: AstNode; stmt: Extract<AstNode, { type: "VariableDeclaration" }> }[]
): void => {
  for (const decl of stmt.declarations) {
    if (decl.id.type !== "Identifier") continue;
    if (isSchemaNamespaceCall(context, decl.init)) schemaVars.add(decl.id.name);
    if (isSchemaCreatorCall(context, decl.init, schemaVars)) {
      candidates.push({ name: decl.id.name, node: decl, stmt });
    }
  }
};

export const requireExportedSchema: Rule = problem(
  "Require top-level Drizzle tables, enums, views, and schemas to be exported so `drizzle-kit` includes them in migrations.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(
            context,
            "pgTable",
            "mysqlTable",
            "sqliteTable",
            "singlestoreTable",
            "mssqlTable",
            "pgEnum",
            "pgView",
            "pgMaterializedView",
            "mysqlView",
            "sqliteView",
            "pgSchema",
            "mysqlSchema",
            "mssqlSchema"
          );
        },
        Program(node) {
          const exportedNames = new Set<string>();
          const schemaVars = new Set<string>();
          const candidates: { name: string; node: AstNode; stmt: Extract<AstNode, { type: "VariableDeclaration" }> }[] =
            [];

          for (const stmt of node.body) {
            if (stmt.type === "ExportNamedDeclaration") {
              collectExportedNames(context, stmt, exportedNames, schemaVars);
            } else if (stmt.type === "ExportDefaultDeclaration") {
              const decl = unwrapExpr(stmt.declaration);
              if (decl?.type === "Identifier") exportedNames.add(decl.name);
            } else if (stmt.type === "VariableDeclaration") {
              collectLocalCandidates(context, stmt, schemaVars, candidates);
            }
          }

          for (const { name, node: declNode, stmt } of candidates) {
            if (exportedNames.has(name)) continue;
            context.report({
              node: declNode,
              message: `Export Drizzle schema definition \`${name}\` — \`drizzle-kit\` ignores non-exported tables, enums, views, and schemas when generating migrations.`,
              ...(stmt.declarations.length === 1 ? { fix: fixer => fixer.insertTextBefore(stmt, "export ") } : {}),
            });
          }
        },
      };
    },
  }
);
