import { bindingOf, constInit, gate, problem, propertyValue, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isPgCoreSource, resolveImport } from "./shared.js";

const resolveOptionsObject = (context: RuleContext, raw: AstNode | undefined): AstNode | null | "unknown" => {
  const node = unwrapExpr(raw);
  if (!node) return null;
  if (node.type === "ObjectExpression") return node;
  if (node.type === "Identifier") {
    const init = unwrapExpr(constInit(bindingOf(context, node)));
    if (init?.type === "ObjectExpression") return init;
    return "unknown";
  }
  return null;
};

const hasWithTimezoneTrue = (context: RuleContext, args: AstNode[]): boolean => {
  const candidate = args.length >= 2 ? args[1] : args[0];
  const resolved = resolveOptionsObject(context, candidate);
  if (resolved === "unknown") return true;
  if (!resolved) return false;
  const prop = unwrapExpr(propertyValue(resolved, "withTimezone"));
  return prop?.type === "Literal" && prop.value === true;
};

export const requireTimestampWithTimezone: Rule = problem(
  "Require `{ withTimezone: true }` on PostgreSQL `timestamp()` columns.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "drizzle-orm/pg-core") && gate(context, "timestamp");
        },
        CallExpression(node) {
          const origin = resolveImport(context, node.callee);
          if (!origin || !isPgCoreSource(origin.source) || origin.imported !== "timestamp") return;
          if (hasWithTimezoneTrue(context, node.arguments)) return;
          context.report({
            node,
            message:
              "Pass `{ withTimezone: true }` to PostgreSQL `timestamp()` so timestamps are stored as `timestamptz` without timezone ambiguity.",
          });
        },
      };
    },
  }
);
