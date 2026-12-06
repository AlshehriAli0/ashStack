import { bindingOf, constInit, gate, problem, propertyValue, unwrapExpr } from "../../../lib/ast.js";
import { swapSameModuleCallFix } from "../../../lib/fix.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isPgCoreSource, resolveImport } from "./shared.js";

const hasLengthOption = (context: RuleContext, args: AstNode[]): boolean => {
  const candidate = args.length >= 2 ? args[1] : args[0];
  const node = unwrapExpr(candidate);
  if (!node) return false;
  if (node.type === "Identifier") {
    const init = unwrapExpr(constInit(bindingOf(context, node)));
    if (init?.type === "ObjectExpression") return propertyValue(init, "length") !== null;
    return true;
  }
  if (node.type !== "ObjectExpression") return false;
  return propertyValue(node, "length") !== null || node.properties.some(prop => prop.type === "SpreadElement");
};

export const noUnboundedVarchar: Rule = problem(
  "Disallow PostgreSQL `varchar()` without `{ length }`; use `text()` instead.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(context, "drizzle-orm/pg-core") && gate(context, "varchar");
        },
        CallExpression(node) {
          const origin = resolveImport(context, node.callee);
          if (!origin || !isPgCoreSource(origin.source) || origin.imported !== "varchar") return;
          if (hasLengthOption(context, node.arguments)) return;
          const fix = swapSameModuleCallFix(context, node.callee, "text");
          context.report({
            node,
            message:
              "Use `text()` instead of unbounded `varchar()` in PostgreSQL, or specify `{ length: ... }` if a max-length constraint is intended.",
            ...(fix ? { fix } : {}),
          });
        },
      };
    },
  }
);
