import { gate, problem } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";

const ARBITRARY_DIR_VARIANT = /(?<![\w-])\[&(?::(?:where|is)\()?:dir\((rtl|ltr)\)\)?\]:/gi;

const reportVariants = (context: RuleContext, node: AstNode, text: string): void => {
  if (!text.includes("[&") || !text.includes(":dir(")) return;
  const raw = context.sourceCode.getText(node);
  const rawMatches = [...raw.matchAll(ARBITRARY_DIR_VARIANT)];
  if (rawMatches.length > 0) {
    for (const match of rawMatches) {
      const dir = (match[1] ?? "").toLowerCase();
      const start = node.range[0] + match.index;
      const end = start + match[0].length;
      context.report({
        node,
        message: `Use the \`${dir}:\` Tailwind variant instead of arbitrary \`${match[0]}\`.`,
        fix: fixer => fixer.replaceTextRange([start, end], `${dir}:`),
      });
    }
    return;
  }
  for (const match of text.matchAll(ARBITRARY_DIR_VARIANT)) {
    const dir = (match[1] ?? "").toLowerCase();
    context.report({
      node,
      message: `Use the \`${dir}:\` Tailwind variant instead of arbitrary \`${match[0]}\`.`,
    });
  }
};

export const preferDirVariant: Rule = problem(
  "Prefer Tailwind's `rtl:` and `ltr:` variants over arbitrary `[&:dir(rtl)]:` / `[&:dir(ltr)]:` selectors.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(context, ":dir(");
        },
        Literal(node) {
          if (typeof node.value === "string") reportVariants(context, node, node.value);
        },
        TemplateElement(node) {
          reportVariants(context, node, node.value.cooked ?? node.value.raw);
        },
      };
    },
  }
);
