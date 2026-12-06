import { componentName, problem } from "../../../lib/ast.js";
import type { RuleFix, RuleFixer } from "../../../lib/fix.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";

const MESSAGE =
  "Compare explicitly (`list.length > 0 &&`), coerce with `!!`, or use a ternary ending in `null` — a `0` leaks into the tree and crashes React Native.";

const COUNT_PROPERTIES = new Set(["length", "size"]);
const ARITHMETIC = new Set(["+", "-", "*", "/", "%", "**"]);

const leaksAValue = (node: AstNode | undefined): boolean => {
  if (node === undefined) return false;
  if (node.type === "MemberExpression") {
    return node.property.type === "Identifier" && COUNT_PROPERTIES.has(node.property.name);
  }
  if (node.type === "Literal") return typeof node.value === "number" || typeof node.value === "string";
  if (node.type === "BinaryExpression") return ARITHMETIC.has(node.operator);
  if (node.type === "TemplateLiteral") return true;
  if (node.type === "LogicalExpression" && node.operator === "&&") return leaksAValue(node.right);
  return false;
};

const isInsideTextElement = (container: AstNode): boolean =>
  container.parent?.type === "JSXElement" && componentName(container.parent.openingElement.name) === "Text";

const buildTernaryFix = (
  context: RuleContext,
  expression: Extract<AstNode, { type: "LogicalExpression" }>
): ((fixer: RuleFixer) => RuleFix[]) | undefined => {
  const { sourceCode } = context;
  const andToken = sourceCode.getTokenAfter(expression.left, token => token.value === "&&");
  if (!andToken) return undefined;
  const openParens = sourceCode
    .getTokensBetween(andToken, expression.right)
    .filter(token => token.value === "(").length;
  const last = sourceCode.getLastToken(expression.right);
  if (!last) return undefined;
  let endTarget: NonNullable<typeof last> = last;
  for (let i = 0; i < openParens; i += 1) {
    const next = sourceCode.getTokenAfter(endTarget);
    if (next?.value !== ")") return undefined;
    endTarget = next;
  }
  const finalToken = endTarget;
  return fixer => [fixer.replaceText(andToken, "?"), fixer.insertTextAfter(finalToken, " : null")];
};

export const noLeakedRender: Rule = problem(
  'Disallow a `&&` guard in JSX on a value this rule can see is a number or a string — a `.length`, a `.size`, arithmetic, a literal. The falsy left operand leaks into the output, and a bare `0` crashes React Native with "Text strings must be rendered within a <Text> component".',
  {
    meta: { fixable: "code" },
    createOnce(context: RuleContext) {
      return {
        JSXExpressionContainer(node) {
          const parentType = node.parent.type;
          if (parentType !== "JSXElement" && parentType !== "JSXFragment") return;
          const expression = node.expression;
          if (expression.type !== "LogicalExpression" || expression.operator !== "&&") return;
          if (!leaksAValue(expression.left)) return;
          const fix = isInsideTextElement(node) ? undefined : buildTernaryFix(context, expression);
          context.report({ node: expression, message: MESSAGE, ...(fix ? { fix } : {}) });
        },
      };
    },
  }
);
