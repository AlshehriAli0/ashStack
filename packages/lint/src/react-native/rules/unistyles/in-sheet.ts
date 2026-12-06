import { calleeName, subtreeHas } from "../../../lib/ast.js";
import type { RuleFix, RuleFixer } from "../../../lib/fix.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { inCreate, isStyleSheetCreate, memberPath, propertyName } from "./shared.js";

const LOGICAL_SPACING_SWAP: Record<string, string> = {
  paddingLeft: "paddingStart",
  paddingRight: "paddingEnd",
  marginLeft: "marginStart",
  marginRight: "marginEnd",
};

const LEGACY_SHADOW = new Set(["shadowColor", "shadowOffset", "shadowOpacity", "shadowRadius", "elevation"]);

const MESSAGES = {
  logicalSpacing: "Use `paddingStart`/`paddingEnd` or `marginStart`/`marginEnd` here, so the spacing mirrors in RTL.",
  rtlInSheet: "Use `rt.rtl` for RTL-dependent styles so Unistyles tracks the dependency natively.",
  screenDimensions: "Use reactive `rt.screen` inside `StyleSheet.create` instead of a `Dimensions.get` snapshot.",
  pixelRatio: "Use reactive `rt.pixelRatio` inside `StyleSheet.create`.",
  fontScale: "Use reactive `rt.fontScale` inside `StyleSheet.create`.",
  statusBar: "Use reactive `rt.statusBar.height` inside `StyleSheet.create`.",
  colorScheme: "Use the Unistyles theme or reactive `rt.colorScheme` inside `StyleSheet.create`.",
  fullRuntime:
    "Use the injected mini runtime (`rt`) inside `StyleSheet.create` instead of `UnistylesRuntime`, so the style recalculates itself.",
  fullRuntimeDestructure:
    "Destructure from the injected mini runtime (`rt`) inside `StyleSheet.create`, not from `UnistylesRuntime`.",
  themeScreen:
    "Use reactive `rt.screen`, or Unistyles breakpoints — `theme.screen` is a module-initialization snapshot.",
  borderCurve:
    'Add `borderCurve` (normally `"continuous"`) alongside `borderRadius`, or the corner renders as a circular arc instead of a squircle.',
  legacyShadow:
    'Use `boxShadow` with CSS syntax, e.g. `boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)"`, instead of the legacy `shadow*`/`elevation` props.',
  asConst:
    "Drop `as const` here — the typed `StyleSheet.create` already narrows the literal. If TS still widens it to `string`, fix the `StyleSheet` import instead.",
};

const isUnistylesStyleSheetImport = (context: RuleContext, node: AstNode): boolean => {
  const scope = context.sourceCode.getScope(node);
  for (let current: typeof scope | null = scope; current; current = current.upper) {
    const binding = current.set.get("StyleSheet");
    if (!binding) continue;
    const def = binding.defs[0];
    if (def?.type !== "ImportBinding") return false;
    const decl = def.node.parent;
    return decl?.type === "ImportDeclaration" && decl.source.value === "react-native-unistyles";
  }
  return false;
};

const isInsideVariantOrLocalObj = (obj: AstNode): boolean => {
  const { parent } = obj;
  if (!parent) return false;
  if (parent.type === "VariableDeclarator") return true;
  if (parent.type === "Property") {
    const key = propertyName(parent);
    if (key === "variants" || key === "compoundVariants") return true;
  }
  return false;
};

const buildLogicalSpacingFix = (
  context: RuleContext,
  node: Extract<AstNode, { type: "Property" }>,
  swapped: string
): ((fixer: RuleFixer) => RuleFix) | undefined => {
  if (node.computed || node.parent.type !== "ObjectExpression") return undefined;
  const obj = node.parent;
  if (isInsideVariantOrLocalObj(obj)) return undefined;
  if (obj.properties.some(prop => prop.type === "Property" && propertyName(prop) === swapped)) return undefined;

  if (node.shorthand && node.key.type === "Identifier") {
    const localName = node.key.name;
    return fixer => fixer.replaceText(node, `${swapped}: ${localName}`);
  }
  if (node.key.type === "Identifier") return fixer => fixer.replaceText(node.key, swapped);
  if (node.key.type === "Literal") {
    const raw = context.sourceCode.getText(node.key);
    const quote = raw.startsWith("'") ? "'" : '"';
    return fixer => fixer.replaceText(node.key, `${quote}${swapped}${quote}`);
  }
  return undefined;
};

const isDirectLiteralAsConst = (node: Extract<AstNode, { type: "TSAsExpression" }>): boolean => {
  if (node.parent.type !== "Property" || node.parent.value !== node || node.parent.parent.type !== "ObjectExpression") {
    return false;
  }
  const expr = node.expression;
  return expr.type === "Literal" || (expr.type === "TemplateLiteral" && expr.expressions.length === 0);
};

export const inSheet: Rule = inCreate(
  "Inside `StyleSheet.create`, require `rt` and theme values rather than Dimensions, PixelRatio, Appearance, I18nManager, StatusBar or `UnistylesRuntime`. It also covers logical spacing, `boxShadow`, `borderCurve` and a redundant `as const`.",
  (context, inside) => ({
    CallExpression(node) {
      if (!inside() || isStyleSheetCreate(node)) return;
      const { callee } = node;
      const path = callee.type === "MemberExpression" ? memberPath(callee) : calleeName(node);
      if (path === "Dimensions.get") context.report({ node, message: MESSAGES.screenDimensions });
      else if (path === "PixelRatio.get") context.report({ node, message: MESSAGES.pixelRatio });
      else if (path === "PixelRatio.getFontScale") context.report({ node, message: MESSAGES.fontScale });
      else if (path === "Appearance.getColorScheme") context.report({ node, message: MESSAGES.colorScheme });
      else if (path === "useColorScheme") context.report({ node, message: MESSAGES.colorScheme });
    },
    MemberExpression(node) {
      if (!inside()) return;
      const { parent } = node;
      if (parent.type === "MemberExpression" && parent.object === node) return;
      const path = memberPath(node);
      if (path === "I18nManager.isRTL") {
        context.report({ node, message: MESSAGES.rtlInSheet });
        return;
      }
      if (path === "StatusBar.currentHeight") {
        context.report({ node, message: MESSAGES.statusBar });
        return;
      }
      if (path.startsWith("UnistylesRuntime.")) {
        context.report({ node, message: MESSAGES.fullRuntime });
        return;
      }
      if (path.startsWith("theme.screen.")) context.report({ node, message: MESSAGES.themeScreen });
    },
    VariableDeclarator(node) {
      if (!inside()) return;
      const { id, init } = node;
      if (id.type !== "ObjectPattern") return;
      if (init?.type === "Identifier" && init.name === "UnistylesRuntime") {
        context.report({ node, message: MESSAGES.fullRuntimeDestructure });
      }
    },
    TSAsExpression(node) {
      if (!inside()) return;
      const { typeAnnotation } = node;
      if (typeAnnotation.type !== "TSTypeReference") return;
      const { typeName } = typeAnnotation;
      if (typeName.type !== "Identifier" || typeName.name !== "const") return;
      const canFix = isDirectLiteralAsConst(node) && isUnistylesStyleSheetImport(context, node);
      context.report({
        node,
        message: MESSAGES.asConst,
        ...(canFix ? { fix: fixer => fixer.replaceText(node, context.sourceCode.getText(node.expression)) } : {}),
      });
    },
    ObjectExpression(node) {
      if (!inside()) return;
      let borderRadius: AstNode | null = null;
      let hasBorderCurve = false;
      for (const property of node.properties) {
        if (property.type !== "Property") continue;
        const name = propertyName(property);
        if (name === "borderRadius") borderRadius = property;
        else if (name === "borderCurve") hasBorderCurve = true;
      }
      if (borderRadius && !hasBorderCurve) context.report({ node: borderRadius, message: MESSAGES.borderCurve });
    },
    Property(node) {
      if (!inside()) return;
      const name = propertyName(node);
      if (LEGACY_SHADOW.has(name)) {
        context.report({ node, message: MESSAGES.legacyShadow });
        return;
      }
      const swapped = LOGICAL_SPACING_SWAP[name];
      if (!swapped) return;
      const usesInsets = subtreeHas(node, current => {
        if (current.type !== "MemberExpression") return false;
        const path = memberPath(current);
        return path === "rt.insets.left" || path === "rt.insets.right";
      });
      if (usesInsets) return;
      const fix = buildLogicalSpacingFix(context, node, swapped);
      context.report({ node, message: MESSAGES.logicalSpacing, ...(fix ? { fix } : {}) });
    },
  }),
  { fixable: "code" }
);
