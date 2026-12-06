import type { AstNode, Rule, RuleBody, RuleContext, Scope, Variable, Visitor } from "./types.js";

const SKIPPED_KEYS = new Set(["parent", "loc", "range", "start", "end", "type"]);

type Predicate = (node: AstNode) => boolean;

const findInEach = (values: Iterable<unknown>, predicate: Predicate): AstNode | null => {
  for (const value of values) {
    const found = findInSubtree(value, predicate);
    if (found) return found;
  }
  return null;
};

const childValues = (node: AstNode): unknown[] => {
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (SKIPPED_KEYS.has(key)) continue;
    if (value !== null && typeof value === "object") values.push(value);
  }
  return values;
};

export const findInSubtree = (node: unknown, predicate: Predicate): AstNode | null => {
  if (node === null || typeof node !== "object") return null;
  if (Array.isArray(node)) return findInEach(node, predicate);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const candidate = node as AstNode;
  if (typeof candidate.type !== "string") return null;
  if (predicate(candidate)) return candidate;
  return findInEach(childValues(candidate), predicate);
};

export const subtreeHas = (node: unknown, predicate: Predicate): boolean => findInSubtree(node, predicate) !== null;

/** The called name: `foo()` and `a.b.foo()` both read as `foo`; anything else is `""`. */
export const calleeName = (node: AstNode | null | undefined): string => {
  if (node?.type !== "CallExpression") return "";
  const { callee } = node;
  if (callee.type === "Identifier") return callee.name;
  if (callee.type === "MemberExpression" && callee.property.type === "Identifier") return callee.property.name;
  return "";
};

/** Every ancestor of `node`, innermost first. */
export const ancestors = function* (node: AstNode): Generator<AstNode> {
  let current: AstNode | null | undefined = node.parent;
  while (current) {
    yield current;
    current = current.parent;
  }
};

export const enclosingCall = (node: AstNode, names: ReadonlySet<string>): AstNode | null => {
  for (const current of ancestors(node)) {
    if (current.type === "CallExpression" && names.has(calleeName(current))) return current;
  }
  return null;
};

export const closestAncestor = (node: AstNode, types: ReadonlySet<string>): AstNode | null => {
  for (const current of ancestors(node)) {
    if (types.has(current.type)) return current;
  }
  return null;
};

export const hasAncestor = (node: AstNode, predicate: Predicate): boolean => {
  for (const current of ancestors(node)) {
    if (predicate(current)) return true;
  }
  return false;
};

export const isWithin = (node: AstNode, container: AstNode): boolean => {
  for (const current of ancestors(node)) {
    if (current === container) return true;
  }
  return false;
};

export const crossesFunctionBefore = (
  node: AstNode,
  container: AstNode,
  functionTypes: ReadonlySet<string>
): boolean => {
  for (const current of ancestors(node)) {
    if (current === container) return false;
    if (functionTypes.has(current.type)) return true;
  }
  return false;
};

export const isMemberCall = (node: AstNode | null | undefined, method: string): boolean =>
  node?.type === "CallExpression" &&
  node.callee.type === "MemberExpression" &&
  !node.callee.computed &&
  node.callee.property.type === "Identifier" &&
  node.callee.property.name === method;

/** The object a method call hangs off: `store.get()` reads as `store`. */
export const receiverName = (node: AstNode | null | undefined): string | null => {
  if (node?.type !== "CallExpression" || node.callee.type !== "MemberExpression") return null;
  const { object } = node.callee;
  return object.type === "Identifier" ? object.name : null;
};

/** The last segment of a JSX tag name: `Animated.View` reads as `View`. */
export const tagIdentifier = (node: AstNode | null | undefined): string => {
  let current = node;
  while (current?.type === "JSXMemberExpression") current = current.property;
  if (current?.type === "JSXIdentifier" || current?.type === "Identifier") return current.name;
  return "";
};

/** The full dotted JSX tag name: `Animated.View` reads as `Animated.View`. Empty when a segment is not a plain name. */
export const tagPath = (node: AstNode | null | undefined): string => {
  if (node?.type === "JSXIdentifier" || node?.type === "Identifier") return node.name;
  if (node?.type !== "JSXMemberExpression") return "";
  const object = tagPath(node.object);
  const property = tagPath(node.property);
  return object === "" || property === "" ? "" : `${object}.${property}`;
};

/** Namespaces and name prefixes that wrap a component without changing which component it is. */
const WRAPPER_PREFIX = /^(?:Animated|Reanimated)/;

/**
 * Which component a tag names, seeing through animation wrappers and nothing
 * else: `Animated.View` and `AnimatedView` both read as `View`, while
 * `Ui.View` reads as `""` — a different component that merely ends in `View`.
 */
export const componentName = (node: AstNode | null | undefined): string => {
  const path = tagPath(node);
  const dot = path.lastIndexOf(".");
  if (dot !== -1) return WRAPPER_PREFIX.test(path.slice(0, dot)) ? path.slice(dot + 1) : "";
  const unwrapped = path.replace(WRAPPER_PREFIX, "");
  return unwrapped === "" ? path : unwrapped;
};

/** The binding an identifier resolves to, walking out from its own scope. */
export const bindingOf = (context: RuleContext, node: AstNode): Variable | undefined => {
  if (node.type !== "Identifier" && node.type !== "JSXIdentifier") return undefined;
  for (let scope: Scope | null = context.sourceCode.getScope(node); scope; scope = scope.upper) {
    const binding = scope.set.get(node.name);
    if (binding) return binding;
  }
  return undefined;
};

export const attributeName = (attribute: AstNode): string => {
  if (attribute.type !== "JSXAttribute") return "";
  const { name } = attribute;
  return name.type === "JSXIdentifier" ? name.name : name.name.name;
};

export const importedSpecifiers = (node: AstNode, source: string): AstNode[] =>
  node.type === "ImportDeclaration" && node.source.value === source ? [...node.specifiers] : [];

/** Named imports from `source`, each as the exported name paired with the local one it was bound to. */
export const importedNames = (node: AstNode, source: string): { imported: string; local: string }[] => {
  const names: { imported: string; local: string }[] = [];
  for (const specifier of importedSpecifiers(node, source)) {
    if (specifier.type !== "ImportSpecifier") continue;
    if (specifier.imported.type !== "Identifier") continue;
    names.push({ imported: specifier.imported.name, local: specifier.local.name });
  }
  return names;
};

/**
 * The names a file reaches one export of a module by: its named import, or a
 * default or namespace import it hangs off. `add` each import declaration,
 * `clear` per file, then `isCall` matches `lazy(...)` and `React.lazy(...)`.
 */
export const importBinding = (source: string, name: string) => {
  const named = new Set<string>();
  const modules = new Set<string>();
  return {
    clear(): void {
      named.clear();
      modules.clear();
    },
    add(node: AstNode): void {
      for (const specifier of importedSpecifiers(node, source)) {
        if (specifier.type === "ImportDefaultSpecifier" || specifier.type === "ImportNamespaceSpecifier") {
          modules.add(specifier.local.name);
        }
      }
      for (const { imported, local } of importedNames(node, source)) {
        if (imported === name) named.add(local);
      }
    },
    isCall(node: AstNode | null | undefined): boolean {
      if (node?.type !== "CallExpression") return false;
      if (node.callee.type === "Identifier") return named.has(node.callee.name);
      return isMemberCall(node, name) && modules.has(receiverName(node) ?? "");
    },
  };
};

/** A property's key as a string: `{ select: f }` and `{ "select": f }` both read as `select`. */
export const propertyKeyName = (node: AstNode): string => {
  if (node.type !== "Property" || node.computed) return "";
  const { key } = node;
  if (key.type === "Identifier") return key.name;
  return key.type === "Literal" ? String(key.value) : "";
};

/**
 * The value an object literal gives one of its own properties, or `null` when
 * it does not spell that property out. Own properties only: a `select` nested
 * inside some other call's options is not this object's `select`.
 */
export const propertyValue = (node: AstNode | null | undefined, name: string): AstNode | null => {
  if (node?.type !== "ObjectExpression") return null;
  for (const property of node.properties) {
    if (property.type === "Property" && propertyKeyName(property) === name) return property.value;
  }
  return null;
};

/** Function-ish node types, for ancestor walks. */
export type FunctionNode = Extract<
  AstNode,
  { type: "FunctionDeclaration" | "FunctionExpression" | "ArrowFunctionExpression" }
>;

export const FUNCTION_TYPES = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);

/** Component or hook name: `Capitalized` or `useX`. */
export const COMPONENT_OR_HOOK = /^(?:[A-Z]|use[A-Z])/;

export const isFunction = (node: AstNode | null | undefined): boolean => !!node && FUNCTION_TYPES.has(node.type);

export const isFunctionNode = (node: AstNode | null | undefined): node is FunctionNode =>
  !!node && FUNCTION_TYPES.has(node.type);

/** The name a function is bound to: its declaration's id, or the variable it initializes. */
export const boundFunctionName = (node: AstNode): string | null => {
  if (node.type === "FunctionDeclaration") return node.id?.name ?? null;
  const { parent } = node;
  if (parent === null || parent.type !== "VariableDeclarator" || parent.id.type !== "Identifier") return null;
  return parent.id.name;
};

/** The innermost function around `node` bound to a component or hook name, or `null`. */
export const enclosingComponentOrHook = (node: AstNode): AstNode | null => {
  for (const current of ancestors(node)) {
    if (!isFunction(current)) continue;
    const name = boundFunctionName(current);
    if (name !== null && COMPONENT_OR_HOOK.test(name)) return current;
  }
  return null;
};

/** Source-text gate for createOnce rules: skip whole files that cannot contain the pattern. */
export const gate = (context: RuleContext, ...markers: string[]): boolean =>
  markers.some(marker => context.sourceCode.text.includes(marker));

/**
 * A rule's first option object, or `fallback` when the consumer passed none.
 * oxlint types options as untyped JSON, so this is the one place a rule's
 * option shape is asserted rather than checked.
 */
export const optionsOf = <T extends object>(context: RuleContext, fallback: T): T =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  (context.options[0] as T | undefined) ?? fallback;

const WRAPPERS = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "ParenthesizedExpression",
  "ChainExpression",
]);

/** Peel TypeScript assertions, parentheses, and optional chains off an expression. */
export const unwrapExpr = (node: AstNode | null | undefined): AstNode | undefined => {
  let current = node;
  while (current && WRAPPERS.has(current.type) && "expression" in current && typeof current.expression === "object") {
    current = current.expression;
  }
  return current ?? undefined;
};

/** Property name of a MemberExpression, including static string computed keys. */
export const memberProp = (node: AstNode): string => {
  if (node.type !== "MemberExpression") return "";
  if (!node.computed && node.property.type === "Identifier") return node.property.name;
  if (node.computed && node.property.type === "Literal" && typeof node.property.value === "string") {
    return node.property.value;
  }
  return "";
};

/** Initializer of a single-definition `const` variable, or `undefined`. */
export const constInit = (variable: Variable | undefined): AstNode | undefined => {
  if (!variable || variable.defs.length !== 1) return undefined;
  const [def] = variable.defs;
  if (def?.type !== "Variable" || def.node.type !== "VariableDeclarator") return undefined;
  if (def.parent?.type !== "VariableDeclaration" || def.parent.kind !== "const" || def.node.id !== def.name) {
    return undefined;
  }
  return def.node.init ?? undefined;
};

/** Static string value of a string literal or 0-expression template literal. */
export const staticString = (raw: AstNode | null | undefined): string | undefined => {
  const node = unwrapExpr(raw);
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
};

/** Static string value of a JSX attribute value (`"foo"` or `{"foo"}` or `` {`foo`} ``). */
export const jsxStaticString = (value: AstNode | null | undefined): string | undefined =>
  staticString(value?.type === "JSXExpressionContainer" ? value.expression : value);

/** Whether an identifier resolves to a local declaration rather than a global. */
export const isShadowed = (context: RuleContext, node: AstNode): boolean =>
  (bindingOf(context, node)?.defs.length ?? 0) > 0;

/** Trailing identifier of a `TSTypeReference` (or `TSTypeAnnotation` wrapping one), e.g. `PgTransaction` or `db.Transaction` → `"Transaction"`. */
export const typeRefName = (node: AstNode | null | undefined): string => {
  const annotation = node?.type === "TSTypeAnnotation" ? node.typeAnnotation : node;
  if (annotation?.type !== "TSTypeReference") return "";
  const { typeName } = annotation;
  if (typeName.type === "Identifier") return typeName.name;
  return typeName.type === "TSQualifiedName" ? typeName.right.name : "";
};

/** Shorthand for a problem rule with a description. */
export const problem = (description: string, rule: RuleBody): Rule => ({
  ...rule,
  meta: { type: "problem", ...rule.meta, docs: { description } },
});

export type { AstNode, Rule, Visitor };
