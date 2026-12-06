import { bindingOf, constInit, gate, problem, propertyValue, unwrapExpr } from "../../../lib/ast.js";
import type { RuleFix, RuleFixer } from "../../../lib/fix.js";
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

const fixOptionsObject = (
  context: RuleContext,
  optNode: Extract<AstNode, { type: "ObjectExpression" }>
): ((fixer: RuleFixer) => RuleFix | null) | undefined => {
  const existing = propertyValue(optNode, "withTimezone");
  if (existing) return fixer => fixer.replaceText(existing, "true");
  if (optNode.properties.length === 0) return fixer => fixer.replaceText(optNode, "{ withTimezone: true }");
  const last = optNode.properties.at(-1);
  if (!last) return undefined;
  const comma = context.sourceCode.text.slice(last.end, optNode.end).trimStart().startsWith(",") ? "" : ",";
  return fixer => fixer.insertTextAfter(last, `${comma} withTimezone: true`);
};

const buildTimestampFix = (
  context: RuleContext,
  node: Extract<AstNode, { type: "CallExpression" }>
): ((fixer: RuleFixer) => RuleFix | null) | undefined => {
  const args = node.arguments;
  if (args.length === 0) {
    return fixer => fixer.replaceTextRange([node.callee.end, node.end], "({ withTimezone: true })");
  }
  const candidate = args.length >= 2 ? args[1] : args[0];
  const optNode = unwrapExpr(candidate);
  if (optNode?.type === "ObjectExpression") return fixOptionsObject(context, optNode);
  if (args.length !== 1 || !candidate || candidate.type === "SpreadElement") return undefined;
  const comma = context.sourceCode.text.slice(candidate.end, node.end).trimStart().startsWith(",") ? "" : ",";
  return fixer => fixer.insertTextAfter(candidate, `${comma} { withTimezone: true }`);
};

export const requireTimestampWithTimezone: Rule = problem(
  "Require `{ withTimezone: true }` on PostgreSQL `timestamp()` columns.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(context, "drizzle-orm/pg-core") && gate(context, "timestamp");
        },
        CallExpression(node) {
          const origin = resolveImport(context, node.callee);
          if (!origin || !isPgCoreSource(origin.source) || origin.imported !== "timestamp") return;
          if (hasWithTimezoneTrue(context, node.arguments)) return;
          const fix = buildTimestampFix(context, node);
          context.report({
            node,
            message:
              "Pass `{ withTimezone: true }` to PostgreSQL `timestamp()` so timestamps are stored as `timestamptz` without timezone ambiguity.",
            ...(fix ? { fix } : {}),
          });
        },
      };
    },
  }
);
