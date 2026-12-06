import { gate, problem, propertyValue, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isQueryFindCall } from "./shared.js";

const checkColumnsObject = (context: RuleContext, raw: AstNode | null): void => {
  const obj = unwrapExpr(raw);
  if (obj?.type !== "ObjectExpression") return;
  let hasTrue = false;
  let hasFalse = false;
  for (const prop of obj.properties) {
    if (prop.type !== "Property") continue;
    const val = unwrapExpr(prop.value);
    if (val?.type !== "Literal" || typeof val.value !== "boolean") continue;
    if (val.value) hasTrue = true;
    else hasFalse = true;
    if (hasTrue && hasFalse) {
      context.report({
        node: obj,
        message:
          "Do not mix `true` and `false` in Drizzle relational `columns` — Drizzle ignores `false` entries when any `true` entry is present. Use only `true` (include) or only `false` (exclude).",
      });
      return;
    }
  }
};

const inspectFindOptions = (context: RuleContext, raw: AstNode | null | undefined): void => {
  const opts = unwrapExpr(raw);
  if (opts?.type !== "ObjectExpression") return;
  checkColumnsObject(context, propertyValue(opts, "columns"));
  const withObj = unwrapExpr(propertyValue(opts, "with"));
  if (withObj?.type !== "ObjectExpression") return;
  for (const prop of withObj.properties) {
    if (prop.type === "Property") inspectFindOptions(context, prop.value);
  }
};

export const noMixedRelationalColumns: Rule = problem(
  "Disallow mixing `true` and `false` values in Drizzle relational `columns` projections.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "columns") && gate(context, "findMany", "findFirst");
        },
        CallExpression(node) {
          if (node.arguments.length === 0 || !isQueryFindCall(unwrapExpr(node.callee))) return;
          inspectFindOptions(context, node.arguments[0]);
        },
      };
    },
  }
);
