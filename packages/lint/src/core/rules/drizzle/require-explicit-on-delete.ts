import { gate, isFunctionNode, memberProp, problem, propertyValue, unwrapExpr } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";

export const requireExplicitOnDelete: Rule = problem(
  "Require an explicit `onDelete` action in Drizzle `.references(() => table.col, { onDelete: ... })` foreign keys.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, ".references(");
        },
        CallExpression(node) {
          if (node.arguments.length === 0) return;
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression" || memberProp(callee) !== "references") return;
          if (!isFunctionNode(unwrapExpr(node.arguments[0]))) return;

          const opts = unwrapExpr(node.arguments[1]);
          if (opts) {
            if (opts.type !== "ObjectExpression") return;
            if (propertyValue(opts, "onDelete") !== null) return;
            if (opts.properties.some(prop => prop.type === "SpreadElement")) return;
          }

          context.report({
            node,
            message:
              'Specify an explicit `onDelete` action (e.g. `{ onDelete: "cascade" }`, `"set null"`, `"restrict"`, or `"no action"`) in `.references()` instead of relying on the implicit default.',
          });
        },
      };
    },
  }
);
