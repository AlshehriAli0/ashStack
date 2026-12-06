import { gate, isFunctionNode, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isTableCall } from "./shared.js";

const returnsObjectLiteral = (fn: AstNode | undefined): Extract<AstNode, { type: "ObjectExpression" }> | null => {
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

const replaceRangeForObject = (context: RuleContext, obj: AstNode): [number, number] => {
  if (obj.parent?.type === "ArrowFunctionExpression" && obj.parent.body === obj) {
    const before = context.sourceCode.getTokenBefore(obj);
    const after = context.sourceCode.getTokenAfter(obj);
    if (before?.value === "(" && after?.value === ")") return [before.range[0], after.range[1]];
  }
  return [obj.range[0], obj.range[1]];
};

const buildArrayReplacement = (
  context: RuleContext,
  obj: Extract<AstNode, { type: "ObjectExpression" }>
): string | null => {
  if (context.sourceCode.getCommentsInside(obj).length > 0) return null;
  const items: string[] = [];
  for (const prop of obj.properties) {
    if (prop.type !== "Property" || prop.method || prop.kind !== "init") return null;
    items.push(context.sourceCode.getText(prop.value));
  }
  return `[${items.join(", ")}]`;
};

export const preferTableConfigArray: Rule = problem(
  "Require the 3rd-argument table config callback in Drizzle table definitions to return an array instead of the deprecated v0.x object form.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(context, "pgTable", "mysqlTable", "sqliteTable", "singlestoreTable", "mssqlTable", ".table(");
        },
        CallExpression(node) {
          if (node.arguments.length < 3 || !isTableCall(unwrapExpr(node.callee))) return;
          const obj = returnsObjectLiteral(node.arguments[2]);
          if (!obj) return;
          const replacement = buildArrayReplacement(context, obj);
          const range = replaceRangeForObject(context, obj);
          context.report({
            node: obj,
            message:
              "Return an array `(table) => [index(...), uniqueIndex(...)]` from the table config callback instead of an object. Drizzle 1.0 removed the legacy object return form.",
            ...(replacement === null ? {} : { fix: fixer => fixer.replaceTextRange(range, replacement) }),
          });
        },
      };
    },
  }
);
