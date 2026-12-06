import { ancestors, attributeName, calleeName, hasAncestor, problem } from "../../../lib/ast.js";
import type { RuleFix, RuleFixer } from "../../../lib/fix.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { CLASS_ATTRIBUTE, CLASS_BINDING } from "./shared.js";

const SIDED = "ml|mr|pl|pr|left|right|scroll-ml|scroll-mr|scroll-pl|scroll-pr";
const CORNERED = "border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br";
const WHOLE = "text-left|text-right|float-left|float-right|clear-left|clear-right";

const UTILITY = String.raw`(?:(?:${SIDED})-\S+|(?:${CORNERED})(?:-\S+)?|${WHOLE})`;
const BOUNDARY = String.raw`[\s"'\`{}]`;
const PHYSICAL_UTILITY = new RegExp(String.raw`(?:^|${BOUNDARY})(?:[^\s:]+:)*!?-?${UTILITY}(?:$|${BOUNDARY})`);

const STEM_SWAP: Record<string, string> = {
  ml: "ms",
  mr: "me",
  pl: "ps",
  pr: "pe",
  left: "start",
  right: "end",
  "scroll-ml": "scroll-ms",
  "scroll-mr": "scroll-me",
  "scroll-pl": "scroll-ps",
  "scroll-pr": "scroll-pe",
  "border-l": "border-s",
  "border-r": "border-e",
  "rounded-l": "rounded-s",
  "rounded-r": "rounded-e",
  "rounded-tl": "rounded-ss",
  "rounded-tr": "rounded-se",
  "rounded-bl": "rounded-es",
  "rounded-br": "rounded-ee",
  "text-left": "text-start",
  "text-right": "text-end",
  "float-left": "float-start",
  "float-right": "float-end",
  "clear-left": "clear-start",
  "clear-right": "clear-end",
};

const TOKEN_RE = new RegExp(
  String.raw`(^|\s)((?:[^\s:]+:)*)(!?-?)(${SIDED}|${CORNERED}|${WHOLE})(-[^\s"'\`{}]+)?(?=$|\s)`,
  "g"
);
const DIR_VARIANT_RE = /(?:^|:)(?:rtl|ltr|\[&[^:\]]*:dir\((?:rtl|ltr)\)\)?\]):/i;
const SIDED_SET = new Set(SIDED.split("|"));
const WHOLE_SET = new Set(WHOLE.split("|"));
const CLASS_COMPOSERS = new Set(["cn", "clsx", "classNames", "classnames", "cx", "twMerge", "twJoin", "cva"]);

const USE_LOGICAL =
  "Swap this for its logical twin so the layout mirrors in RTL: `ms`/`me` for `ml`/`mr`, `text-start` for `text-left`. Insets, borders and corners follow.";

const inClassValue = (node: AstNode): boolean =>
  hasAncestor(node, current => {
    if (current.type === "JSXAttribute") return CLASS_ATTRIBUTE.test(attributeName(current));
    if (current.type !== "VariableDeclarator") return false;
    return current.id.type === "Identifier" && CLASS_BINDING.test(current.id.name);
  });

const TRANSPARENT_ANCESTORS = new Set([
  "TemplateLiteral",
  "JSXExpressionContainer",
  "ArrayExpression",
  "ObjectExpression",
]);

const isPassThroughAncestor = (anc: AstNode, child: AstNode): boolean => {
  if (TRANSPARENT_ANCESTORS.has(anc.type)) return true;
  if (anc.type === "ConditionalExpression") return anc.test !== child;
  if (anc.type === "LogicalExpression") return !(anc.operator === "&&" && anc.left === child);
  if (anc.type === "Property") return anc.key === child && !anc.computed;
  return anc.type === "CallExpression" && CLASS_COMPOSERS.has(calleeName(anc));
};

/** Strict position check for autofix: never rewrite strings inside comparisons, computed keys, or config property values. */
const isSafeClassFixPosition = (node: AstNode): boolean => {
  let child: AstNode = node;
  for (const anc of ancestors(node)) {
    if (anc.type === "JSXAttribute") return CLASS_ATTRIBUTE.test(attributeName(anc));
    if (anc.type === "VariableDeclarator") {
      return anc.init === child && anc.id.type === "Identifier" && CLASS_BINDING.test(anc.id.name);
    }
    if (!isPassThroughAncestor(anc, child)) return false;
    child = anc;
  }
  return false;
};

const templateEndTrim = (raw: string): number => {
  if (raw.endsWith("${")) return 2;
  return raw.endsWith("`") ? 1 : 0;
};

const innerContentRange = (node: AstNode, raw: string): [number, number] | null => {
  if (node.type === "Literal") return [node.range[0] + 1, node.range[1] - 1];
  if (node.type !== "TemplateElement") return null;
  const startOffset = raw.startsWith("`") || raw.startsWith("}") ? 1 : 0;
  return [node.range[0] + startOffset, node.range[1] - templateEndTrim(raw)];
};

const isTemplateEdgeTouch = (node: AstNode, matchStart: number, matchEnd: number, contentLen: number): boolean => {
  if (node.type !== "TemplateElement" || node.parent.type !== "TemplateLiteral") return false;
  if (node.parent.quasis[0] !== node && matchStart === 0) return true;
  return !node.tail && matchEnd === contentLen;
};

const matchToEdit = (
  node: AstNode,
  contentStart: number,
  contentLen: number,
  match: RegExpExecArray
): { start: number; end: number; replacement: string } | null => {
  const leading = match[1] ?? "";
  const variants = match[2] ?? "";
  const modifier = match[3] ?? "";
  const stem = match[4] ?? "";
  const suffix = match[5] ?? "";
  if ((SIDED_SET.has(stem) && suffix === "") || (WHOLE_SET.has(stem) && suffix !== "")) return null;
  if (DIR_VARIANT_RE.test(variants)) return null;

  const tokenStart = match.index + leading.length;
  const tokenEnd = match.index + match[0].length;
  if (isTemplateEdgeTouch(node, tokenStart, tokenEnd, contentLen)) return null;

  const replacement = STEM_SWAP[stem];
  if (!replacement) return null;
  const start = contentStart + tokenStart + variants.length + modifier.length;
  return { start, end: start + stem.length, replacement };
};

const buildLogicalEdits = (context: RuleContext, node: AstNode): ((fixer: RuleFixer) => RuleFix[]) | undefined => {
  if (!isSafeClassFixPosition(node)) return undefined;
  const bounds = innerContentRange(node, context.sourceCode.getText(node));
  if (!bounds) return undefined;
  const [contentStart, contentEnd] = bounds;
  const content = context.sourceCode.text.slice(contentStart, contentEnd);
  const edits: { start: number; end: number; replacement: string }[] = [];

  for (const match of content.matchAll(TOKEN_RE)) {
    const edit = matchToEdit(node, contentStart, content.length, match);
    if (edit) edits.push(edit);
  }

  if (edits.length === 0) return undefined;
  return fixer => edits.map(e => fixer.replaceTextRange([e.start, e.end], e.replacement));
};

export const useLogicalClasses: Rule = problem(
  "Require a logical Tailwind utility over its physical left/right twin, so a right-to-left layout mirrors. Reads class props and bindings named after classes, through variant prefixes and the `!` and `-` modifiers.",
  {
    meta: { fixable: "code" },
    createOnce(context: RuleContext) {
      return {
        before() {
          return PHYSICAL_UTILITY.test(context.sourceCode.text);
        },
        Literal(node) {
          if (typeof node.value !== "string") return;
          if (!PHYSICAL_UTILITY.test(node.value)) return;
          if (!inClassValue(node)) return;
          const fix = buildLogicalEdits(context, node);
          context.report({ node, message: USE_LOGICAL, ...(fix ? { fix } : {}) });
        },
        TemplateElement(node) {
          if (!PHYSICAL_UTILITY.test(node.value.raw)) return;
          if (!inClassValue(node)) return;
          const fix = buildLogicalEdits(context, node);
          context.report({ node, message: USE_LOGICAL, ...(fix ? { fix } : {}) });
        },
      };
    },
  }
);
