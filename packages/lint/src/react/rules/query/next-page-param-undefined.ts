import {
  crossesFunctionBefore,
  findInSubtree,
  FUNCTION_TYPES,
  gate,
  isFunctionNode,
  isShadowed,
  problem,
  propertyKeyName,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";

const NEXT_PAGE_PARAM_NULL =
  "Return `undefined` to signal there are no more pages — `null` reads as a real next cursor, so the list keeps fetching forever.";

const returnsNull = (node: AstNode): boolean =>
  node.type === "ReturnStatement" && node.argument?.type === "Literal" && node.argument.value === null;

/** `() => null` returns null without a ReturnStatement to find. */
const arrowReturningNull = (node: AstNode): AstNode | null =>
  node.type === "ArrowFunctionExpression" && node.body.type === "Literal" && node.body.value === null
    ? node.body
    : null;

const canSafelyFix = (context: RuleContext, fn: AstNode, nullNode: AstNode): boolean => {
  if (isFunctionNode(fn) && fn.returnType) return false;
  const scope = context.sourceCode.getScope(nullNode);
  for (let s: typeof scope | null = scope; s; s = s.upper) {
    const binding = s.set.get("undefined");
    if (binding && binding.defs.length > 0) return false;
  }
  return !isShadowed(context, nullNode);
};

export const nextPageParamUndefined: Rule = problem("Disallow `return null` in the body of a `getNextPageParam`.", {
  meta: { fixable: "code" },
  createOnce(context: RuleContext) {
    return {
      before() {
        return gate(context, "getNextPageParam");
      },
      Property(node) {
        if (propertyKeyName(node) !== "getNextPageParam") return;
        const { value } = node;
        const found = arrowReturningNull(value) ?? findInSubtree(value, returnsNull);
        if (!found || crossesFunctionBefore(found, value, FUNCTION_TYPES)) return;
        const nullLiteral = found.type === "ReturnStatement" ? found.argument : found;
        const fixable = nullLiteral !== null && canSafelyFix(context, value, nullLiteral);
        context.report({
          node: value,
          message: NEXT_PAGE_PARAM_NULL,
          ...(fixable ? { fix: fixer => fixer.replaceText(nullLiteral, "undefined") } : {}),
        });
      },
    };
  },
});
