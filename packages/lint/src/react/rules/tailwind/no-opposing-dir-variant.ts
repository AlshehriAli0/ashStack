import {
  attributeName,
  bindingOf,
  constInit,
  gate,
  jsxStaticString,
  optionsOf,
  problem,
  propertyKeyName,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext, Variable } from "../../../lib/types.js";
import { KNOWN_COMPOSERS } from "./shared.js";

interface OpposingDirOptions {
  components?: string[];
}

const CLASS_HELPERS = new Set([...KNOWN_COMPOSERS, "cx", "mergeClassName"]);
const DESCENDANT_RE = /[ >+~_]/;

const isDescendantSegment = (segment: string): boolean => {
  if (segment === "*" || segment === "**") return true;
  return segment.startsWith("[&") && DESCENDANT_RE.test(segment.slice(2));
};

const hasOpposingVariant = (token: string, opposing: string): boolean => {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === "[") depth += 1;
    else if (ch === "]" && depth > 0) depth -= 1;
    else if (ch === ":" && depth === 0) {
      const seg = token.slice(start, i);
      if (isDescendantSegment(seg)) return false;
      if (seg === opposing) return true;
      start = i + 1;
    }
  }
  return false;
};

const findOpposingToken = (text: string, opposing: string): string | null => {
  const needle = `${opposing}:`;
  if (!text.includes(needle)) return null;
  for (const token of text.split(/\s+/)) {
    if (token.includes(needle) && hasOpposingVariant(token, opposing)) return token;
  }
  return null;
};

interface InspectCtx {
  context: RuleContext;
  opposing: "rtl" | "ltr";
  dirValue: "rtl" | "ltr";
  visiting: Set<Variable>;
  reported: Set<string>;
  reportNode?: AstNode;
}

const reportToken = (ctx: InspectCtx, node: AstNode, token: string): void => {
  const target = ctx.reportNode ?? node;
  const key = `${target.range[0]}:${token}`;
  if (ctx.reported.has(key)) return;
  ctx.reported.add(key);
  ctx.context.report({
    node: target,
    message: `Dead \`${ctx.opposing}:\` variant \`${token}\` on element with static \`dir="${ctx.dirValue}"\`. Place it on an ancestor or remove it.`,
  });
};

const inspectString = (node: AstNode, text: string, ctx: InspectCtx): void => {
  const bad = findOpposingToken(text, ctx.opposing);
  if (bad !== null) reportToken(ctx, node, bad);
};

const inspectIdentifier = (node: Extract<AstNode, { type: "Identifier" }>, ctx: InspectCtx): void => {
  const variable = bindingOf(ctx.context, node);
  const init = constInit(variable);
  if (!variable || !init || ctx.visiting.has(variable)) return;
  ctx.visiting.add(variable);
  inspectExpr(init, { ...ctx, reportNode: ctx.reportNode ?? node });
  ctx.visiting.delete(variable);
};

const inspectList = (items: (AstNode | null)[], ctx: InspectCtx): void => {
  for (const item of items) {
    if (item) inspectExpr(item.type === "SpreadElement" ? item.argument : item, ctx);
  }
};

const inspectObject = (node: Extract<AstNode, { type: "ObjectExpression" }>, ctx: InspectCtx): void => {
  for (const prop of node.properties) {
    if (prop.type === "Property") inspectString(prop.key, propertyKeyName(prop), ctx);
  }
};

const inspectCompound = (node: AstNode, ctx: InspectCtx): void => {
  switch (node.type) {
    case "CallExpression": {
      const callee = unwrapExpr(node.callee);
      if (callee?.type === "Identifier" && CLASS_HELPERS.has(callee.name)) inspectList(node.arguments, ctx);
      return;
    }
    case "ConditionalExpression":
      inspectExpr(node.consequent, ctx);
      inspectExpr(node.alternate, ctx);
      return;
    case "LogicalExpression":
      if (node.operator === "||" || node.operator === "??") inspectExpr(node.left, ctx);
      inspectExpr(node.right, ctx);
      return;
    case "BinaryExpression":
      if (node.operator === "+") {
        inspectExpr(node.left, ctx);
        inspectExpr(node.right, ctx);
      }
      return;
    case "ArrayExpression":
      inspectList(node.elements, ctx);
      return;
    case "ObjectExpression":
      inspectObject(node, ctx);
      return;
    default:
      return;
  }
};

const inspectExpr = (raw: AstNode | undefined, ctx: InspectCtx): void => {
  const node = unwrapExpr(raw);
  if (!node) return;
  if (node.type === "Literal" && typeof node.value === "string") {
    inspectString(node, node.value, ctx);
  } else if (node.type === "TemplateLiteral") {
    for (const q of node.quasis) inspectString(q, q.value.cooked ?? q.value.raw, ctx);
    inspectList(node.expressions, ctx);
  } else if (node.type === "Identifier") {
    inspectIdentifier(node, ctx);
  } else {
    inspectCompound(node, ctx);
  }
};

const isSingleRoot = (
  opening: Extract<AstNode, { type: "JSXOpeningElement" }>,
  extra: ReadonlySet<string>
): boolean => {
  if (opening.name.type !== "JSXIdentifier") return false;
  const { name } = opening.name;
  const code = name.charCodeAt(0);
  return (code >= 97 && code <= 122) || extra.has(name);
};

const findDirAndClass = (
  attrs: Extract<AstNode, { type: "JSXOpeningElement" }>["attributes"]
): { dirValue: "ltr" | "rtl"; classValue: AstNode } | null => {
  let dirValue: "ltr" | "rtl" | "" = "";
  let classValue: AstNode | null = null;
  for (const attr of attrs) {
    if (attr.type === "JSXSpreadAttribute") {
      dirValue = "";
      continue;
    }
    const name = attributeName(attr);
    if (name === "dir") {
      const val = jsxStaticString(attr.value)?.toLowerCase();
      dirValue = val === "ltr" || val === "rtl" ? val : "";
    } else if (name === "className" && attr.value) {
      classValue = attr.value;
    }
  }
  return dirValue !== "" && classValue ? { dirValue, classValue } : null;
};

export const noOpposingDirVariant: Rule = problem(
  "Disallow dead `rtl:` Tailwind variants on `dir='ltr'` elements and dead `ltr:` variants on `dir='rtl'` elements.",
  {
    meta: {
      schema: [
        {
          type: "object",
          properties: {
            components: {
              type: "array",
              items: { type: "string" },
              default: [],
              description:
                "Additional single-root component names that forward `dir` and `className` onto one DOM node.",
            },
          },
          additionalProperties: false,
        },
      ],
    },
    createOnce(context) {
      let extra: Set<string> = new Set();
      return {
        before() {
          if (!gate(context, "rtl:", "ltr:")) return false;
          if (!gate(context, "dir")) return false;
          extra = new Set(optionsOf<OpposingDirOptions>(context, {}).components ?? []);
          return true;
        },
        JSXOpeningElement(node) {
          if (node.attributes.length < 2 || !isSingleRoot(node, extra)) return;
          const found = findDirAndClass(node.attributes);
          if (!found) return;
          const opposing = found.dirValue === "ltr" ? "rtl" : "ltr";
          const target =
            found.classValue.type === "JSXExpressionContainer" ? found.classValue.expression : found.classValue;
          inspectExpr(target, {
            context,
            opposing,
            dirValue: found.dirValue,
            visiting: new Set(),
            reported: new Set(),
          });
        },
      };
    },
  }
);
