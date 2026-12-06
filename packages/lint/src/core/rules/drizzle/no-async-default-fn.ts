import { gate, isFunctionNode, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";

const SYNC_DEFAULT_METHODS = new Set(["$defaultFn", "$onUpdateFn", "$default", "$onUpdate"]);

export const noAsyncDefaultFn: Rule = problem(
  "Disallow `async` functions passed to Drizzle column `.$defaultFn()`, `.$onUpdateFn()`, `.$default()`, or `.$onUpdate()`.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "$defaultFn", "$onUpdateFn", "$default(", "$onUpdate(");
        },
        CallExpression(node) {
          if (node.arguments.length === 0) return;
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression") return;
          const method = memberProp(callee);
          if (!SYNC_DEFAULT_METHODS.has(method)) return;

          const fn = unwrapExpr(node.arguments[0]);
          if (!isFunctionNode(fn) || !fn.async) return;

          context.report({
            node: fn,
            message: `Do not pass an \`async\` function to \`.${method}()\` — Drizzle invokes it synchronously and will store/pass a \`Promise\` instead of the resolved value.`,
          });
        },
      };
    },
  }
);
