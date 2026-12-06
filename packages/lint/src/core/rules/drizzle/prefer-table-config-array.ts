import { gate, isFunctionNode, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";
import { isTableCall } from "./shared.js";

const returnsObjectLiteral = (fn: AstNode | undefined): AstNode | null => {
  const node = unwrapExpr(fn);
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

export const preferTableConfigArray: Rule = problem(
  "Require the 3rd-argument table config callback in Drizzle table definitions to return an array instead of the deprecated v0.x object form.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "pgTable", "mysqlTable", "sqliteTable", "singlestoreTable", "mssqlTable", ".table(");
        },
        CallExpression(node) {
          if (node.arguments.length < 3 || !isTableCall(unwrapExpr(node.callee))) return;
          const obj = returnsObjectLiteral(node.arguments[2]);
          if (!obj) return;
          context.report({
            node: obj,
            message:
              "Return an array `(table) => [index(...), uniqueIndex(...)]` from the table config callback instead of an object. Drizzle 1.0 removed the legacy object return form.",
          });
        },
      };
    },
  }
);
