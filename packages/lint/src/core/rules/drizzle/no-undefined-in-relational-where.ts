import { gate, problem, propertyValue, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isExplicitUndefined, isQueryFindCall } from "./shared.js";

const reportUndefinedValues = (context: RuleContext, raw: AstNode | undefined): void => {
  const node = unwrapExpr(raw);
  if (node?.type !== "ObjectExpression") return;
  for (const prop of node.properties) {
    if (prop.type !== "Property") continue;
    if (isExplicitUndefined(context, prop.value)) {
      context.report({
        node: prop.value,
        message:
          "Do not pass explicit `undefined` in a Drizzle 1.0 relational `where` filter — it throws at runtime. Omit the key conditionally or use `EmptyFilter` from `drizzle-orm/relations`.",
      });
    } else {
      reportUndefinedValues(context, prop.value);
    }
  }
};

export const noUndefinedInRelationalWhere: Rule = problem(
  "Disallow explicit `undefined` values inside Drizzle 1.0 relational `where` filter objects (`db.query.*.findMany` / `findFirst`), which throw at runtime.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "findMany", "findFirst") && gate(context, "where") && gate(context, "undefined", "void");
        },
        CallExpression(node) {
          if (node.arguments.length === 0 || !isQueryFindCall(unwrapExpr(node.callee))) return;
          const where = propertyValue(unwrapExpr(node.arguments[0]), "where");
          if (where) reportUndefinedValues(context, where);
        },
      };
    },
  }
);
