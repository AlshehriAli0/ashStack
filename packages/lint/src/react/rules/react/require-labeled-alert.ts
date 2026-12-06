import { attributeName, gate, jsxStaticString, problem, subtreeHas } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";

const LABEL_ATTRS = new Set(["aria-label", "aria-labelledby"]);
const LIST_METHODS = new Set(["map", "flatMap"]);
const INTERACTIVE_TAGS = new Set(["button", "a", "input", "select", "textarea", "summary", "Button", "Link"]);

const hasNonEmptyLabel = (value: AstNode | null | undefined): boolean => {
  if (!value) return false;
  const staticStr = jsxStaticString(value);
  if (staticStr !== undefined) return staticStr.trim().length > 0;
  return value.type === "JSXExpressionContainer" && value.expression.type !== "JSXEmptyExpression";
};

const isInsideListMap = (node: AstNode): boolean => {
  for (let cur = node.parent; cur; cur = cur.parent) {
    if (cur.type === "FunctionDeclaration") return false;
    if (cur.type === "ArrowFunctionExpression" || cur.type === "FunctionExpression") {
      const call = cur.parent;
      if (call.type !== "CallExpression" || call.arguments[0] !== cur) return false;
      const { callee } = call;
      return (
        callee.type === "MemberExpression" &&
        !callee.computed &&
        callee.property.type === "Identifier" &&
        LIST_METHODS.has(callee.property.name)
      );
    }
  }
  return false;
};

const hasInteractiveDescendant = (node: Extract<AstNode, { type: "JSXElement" }>): boolean =>
  subtreeHas(node.children, child => {
    if (child.type !== "JSXOpeningElement") return false;
    if (child.name.type === "JSXIdentifier" && INTERACTIVE_TAGS.has(child.name.name)) return true;
    return child.attributes.some(attr => attr.type === "JSXAttribute" && attributeName(attr) === "onClick");
  });

const hasMultipleElementChildren = (node: Extract<AstNode, { type: "JSXElement" }>): boolean => {
  let count = 0;
  for (const child of node.children) {
    if (child.type !== "JSXElement" && child.type !== "JSXFragment") continue;
    count += 1;
    if (count >= 2) return true;
  }
  return false;
};

const isCompoundAlert = (node: Extract<AstNode, { type: "JSXElement" }>): boolean =>
  hasInteractiveDescendant(node) || hasMultipleElementChildren(node);

const scanAlertAttrs = (attrs: Extract<AstNode, { type: "JSXOpeningElement" }>["attributes"]) => {
  let roleAttr: AstNode | null = null;
  let hasKey = false;
  for (const attr of attrs) {
    if (attr.type === "JSXSpreadAttribute") return null;
    const name = attributeName(attr);
    if (LABEL_ATTRS.has(name) && hasNonEmptyLabel(attr.value)) return null;
    if (name === "role" && jsxStaticString(attr.value) === "alert") roleAttr = attr;
    if (name === "key") hasKey = true;
  }
  return roleAttr ? { roleAttr, hasKey } : null;
};

export const requireLabeledAlert: Rule = problem(
  "Require an accessible name (`aria-label` or `aria-labelledby`) on compound or repeated `role='alert'` elements so assistive technology can distinguish concurrent alerts.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "role") && gate(context, "alert");
        },
        JSXElement(node) {
          const found = scanAlertAttrs(node.openingElement.attributes);
          if (!found) return;
          const repeated = found.hasKey || isInsideListMap(node);
          if (!repeated && !isCompoundAlert(node)) return;
          const tag = node.openingElement.name.type === "JSXIdentifier" ? node.openingElement.name.name : "element";
          const message = repeated
            ? 'Repeated `role="alert"` element needs an accessible name via `aria-labelledby` or `aria-label` so concurrent alerts do not share an empty name.'
            : `Compound \`<${tag} role="alert">\` needs an accessible name via \`aria-labelledby\` or \`aria-label\` so assistive technology can distinguish concurrent alerts.`;
          context.report({ node: found.roleAttr, message });
        },
      };
    },
  }
);
