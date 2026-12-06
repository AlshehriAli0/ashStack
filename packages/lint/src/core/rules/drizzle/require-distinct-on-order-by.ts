import { calleeName, gate, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { walkFluentChain } from "./shared.js";

const ORDER_WRAPPERS = new Set(["asc", "desc"]);

const unwrapOrderArg = (raw: AstNode): AstNode => {
  const node = unwrapExpr(raw) ?? raw;
  if (node.type !== "CallExpression" || node.arguments.length !== 1) return node;
  if (!ORDER_WRAPPERS.has(calleeName(node))) return node;
  const [inner] = node.arguments;
  return inner ? (unwrapExpr(inner) ?? inner) : node;
};

const normalizedText = (context: RuleContext, node: AstNode): string =>
  context.sourceCode.getText(node).replace(/\s+/g, "");

export const requireDistinctOnOrderBy: Rule = problem(
  "Require `.orderBy(...)` on `.selectDistinctOn([...])` queries to start with the `DISTINCT ON` columns, as required by PostgreSQL.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "selectDistinctOn");
        },
        CallExpression(node) {
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression" || memberProp(callee) !== "selectDistinctOn") return;
          const colsArg = unwrapExpr(node.arguments[0]);
          if (colsArg?.type !== "ArrayExpression" || colsArg.elements.length === 0) return;

          const distinctCols = new Set<string>();
          for (const el of colsArg.elements) {
            if (!el || el.type === "SpreadElement") return;
            distinctCols.add(normalizedText(context, unwrapExpr(el) ?? el));
          }

          const orderStep = walkFluentChain(node).find(step => step.method === "orderBy");
          if (!orderStep) return;

          const orderArgs = orderStep.call.arguments;
          if (orderArgs.some(arg => arg.type === "SpreadElement")) return;

          const leading = new Set<string>();
          for (let i = 0; i < distinctCols.size; i += 1) {
            const arg = orderArgs[i];
            if (!arg) break;
            leading.add(normalizedText(context, unwrapOrderArg(arg)));
          }

          const matches = leading.size === distinctCols.size && [...distinctCols].every(col => leading.has(col));
          if (matches) return;

          context.report({
            node: orderStep.call,
            message:
              "`.orderBy(...)` on `.selectDistinctOn([...])` must start with the `DISTINCT ON` columns (in any order) or PostgreSQL will throw a runtime SQL error.",
          });
        },
      };
    },
  }
);
