import { problem } from "../../../lib/ast.js";
import type { RuleFix, RuleFixer } from "../../../lib/fix.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";

const MESSAGES = {
  nativeEnum: "Call `z.enum()` here — same arguments, and `z.nativeEnum()` is deprecated in Zod 4.",
  literalUnion: "Replace this union with `z.enum([...])` listing the same string values.",
};

type Call = Extract<AstNode, { type: "CallExpression" }>;

const isZodCall = (node: Call, method: string): boolean => {
  const { callee } = node;
  if (callee.type !== "MemberExpression") return false;
  const { object, property } = callee;
  if (object.type !== "Identifier" || object.name !== "z") return false;
  return property.type === "Identifier" && property.name === method;
};

const isStringLiteralCall = (node: AstNode | null | undefined): node is Call => {
  if (node?.type !== "CallExpression" || !isZodCall(node, "literal")) return false;
  const args = node.arguments;
  if (args.length !== 1) return false;
  const [first] = args;
  return first?.type === "Literal" && typeof first.value === "string";
};

const accessesOptions = (node: Call): boolean =>
  node.parent.type === "MemberExpression" &&
  node.parent.object === node &&
  !node.parent.computed &&
  node.parent.property.type === "Identifier" &&
  node.parent.property.name === "options";

const buildUnionFix = (
  context: RuleContext,
  node: Call,
  elements: Call[]
): ((fixer: RuleFixer) => RuleFix[]) | undefined => {
  if (node.typeArguments || accessesOptions(node)) return undefined;
  if (node.callee.type !== "MemberExpression") return undefined;
  if (elements.some(el => context.sourceCode.getCommentsInside(el).length > 0)) return undefined;
  const methodProp = node.callee.property;
  const args = elements.map(el => el.arguments[0]);
  if (args.some(arg => !arg)) return undefined;
  return fixer => [
    fixer.replaceText(methodProp, "enum"),
    ...elements.map((el, i) => fixer.replaceText(el, context.sourceCode.getText(args[i]))),
  ];
};

export const preferEnum: Rule = problem(
  "Disallow `z.nativeEnum()` and any `z.union()` whose members are all `z.literal()` strings.",
  {
    meta: { fixable: "code" },
    createOnce(context: RuleContext) {
      return {
        CallExpression(node) {
          if (isZodCall(node, "nativeEnum")) {
            const prop = node.callee.type === "MemberExpression" ? node.callee.property : null;
            context.report({
              node,
              message: MESSAGES.nativeEnum,
              ...(prop && !node.typeArguments ? { fix: fixer => fixer.replaceText(prop, "enum") } : {}),
            });
            return;
          }
          if (!isZodCall(node, "union")) return;
          const [members] = node.arguments;
          if (members?.type !== "ArrayExpression") return;
          const { elements } = members;
          if (elements.length === 0 || !elements.every(isStringLiteralCall)) return;
          const fix = buildUnionFix(context, node, elements);
          context.report({
            node,
            message: MESSAGES.literalUnion,
            ...(fix ? { fix } : {}),
          });
        },
      };
    },
  }
);
