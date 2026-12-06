import { bindingOf, constInit, isShadowed, memberProp, propertyKeyName, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, RuleContext } from "../../../lib/types.js";

export type Call = Extract<AstNode, { type: "CallExpression" }>;
type FunctionNode = Extract<
  AstNode,
  { type: "FunctionDeclaration" | "FunctionExpression" | "TSDeclareFunction" | "TSEmptyBodyFunctionExpression" }
>;
export type InlineFunction =
  | Extract<AstNode, { type: "ArrowFunctionExpression" }>
  | (FunctionNode & { type: "FunctionExpression" });

export const inlineFunction = (node: AstNode | null | undefined): node is InlineFunction =>
  node?.type === "ArrowFunctionExpression" || node?.type === "FunctionExpression";

export const memberName = (node: AstNode): string | undefined => {
  const prop = memberProp(node);
  return prop === "" ? undefined : prop;
};

const importedAs = (node: AstNode): string | undefined => {
  if (node.type === "ImportNamespaceSpecifier") return "*";
  if (node.type !== "ImportSpecifier" || node.importKind === "type") return undefined;
  return node.imported.type === "Identifier" ? node.imported.name : node.imported.value;
};

const importPath = (context: RuleContext, node: AstNode): string | undefined => {
  if (node.type !== "Identifier") return undefined;
  const def = bindingOf(context, node)?.defs[0];
  if (def?.type !== "ImportBinding") return undefined;
  const declaration = def.node.parent;
  if (declaration?.type !== "ImportDeclaration" || declaration.importKind === "type") return undefined;

  const name = importedAs(def.node);
  return name === "*" ? declaration.source.value : name && `${declaration.source.value}/${name}`;
};

export const modulePath = (context: RuleContext, node: AstNode): string | undefined => {
  const target = unwrapExpr(node);
  if (!target) return undefined;
  if (target.type !== "MemberExpression") return importPath(context, target);
  const from = modulePath(context, target.object);
  const name = memberProp(target);
  return from && name !== "" ? `${from}/${name}` : undefined;
};

export const isPipeCall = (context: RuleContext, node: AstNode): boolean => {
  const path = modulePath(context, node);
  return path === "effect/pipe" || path === "effect/Function/pipe";
};

export const directConstInit = (context: RuleContext, node: AstNode): AstNode | undefined =>
  node.type === "Identifier" ? constInit(bindingOf(context, node)) : undefined;

/** Match package imports and aliases by their scope binding, including the root namespace form. */
export const effectMember = (context: RuleContext, node: AstNode): string | undefined => {
  const path = modulePath(context, node);
  const prefix = "effect/Effect/";
  return path?.startsWith(prefix) ? path.slice(prefix.length) : undefined;
};

export const globalName = (context: RuleContext, node: AstNode): string | undefined =>
  node.type === "Identifier" && !isShadowed(context, node) ? node.name : undefined;

export const globalPath = (context: RuleContext, node: AstNode): string | undefined => {
  if (node.type !== "MemberExpression") return globalName(context, node);

  const object = globalPath(context, node.object);
  const name = memberProp(node);
  if (!object || name === "") return undefined;
  return object === "globalThis" ? name : `${object}.${name}`;
};

export const effectMethod = (context: RuleContext, call: Call): string | undefined =>
  effectMember(context, call.callee);

const FUNCTIONS = new Set(["fn", "fnUntraced", "fnUntracedEager"]);

/** The Effect generator/function body, excluding optional pipeable arguments. */
export const effectBody = (context: RuleContext, call: Call): InlineFunction | undefined => {
  const method = effectMethod(context, call);
  const [first, second] = call.arguments;
  if (method === "gen") {
    if (inlineFunction(first)) return first;
    return inlineFunction(second) ? second : undefined;
  }

  const factory = call.callee.type === "CallExpression" ? effectMethod(context, call.callee) : undefined;
  if ((FUNCTIONS.has(method ?? "") || factory === "fn") && inlineFunction(first)) return first;
  return undefined;
};

/** An inline option whose value cannot be overwritten by a later spread or computed key. */
export const effectOption = (node: AstNode | undefined, name: string): AstNode | undefined => {
  if (node?.type !== "ObjectExpression") return undefined;
  for (let i = node.properties.length - 1; i >= 0; i -= 1) {
    const property = node.properties[i];
    if (property?.type !== "Property" || property.computed) return undefined;
    if (propertyKeyName(property) === name) return property.value;
  }
  return undefined;
};

export const promiseThunk = (context: RuleContext, call: Call): InlineFunction | undefined => {
  const method = effectMethod(context, call);
  if (method !== "promise" && method !== "tryPromise") return undefined;
  const [first] = call.arguments;
  const thunk = method === "tryPromise" ? (effectOption(first, "try") ?? first) : first;
  return inlineFunction(thunk) ? thunk : undefined;
};
