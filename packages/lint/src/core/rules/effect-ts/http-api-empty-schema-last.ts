import { gate, memberProp, problem, propertyKeyName, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { directConstInit, isPipeCall, modulePath } from "./shared.js";

const EMPTY_HTTP_PROPS = ["NoContent", "Created", "Accepted"] as const;
const ENDPOINT_LIST_KEYS = new Set(["error", "success"]);
const MIDDLEWARE_LIST_KEYS = new Set(["error"]);

const isHttpApiPath = (path: string | undefined, group: string, member?: string): boolean => {
  if (!path) return false;
  const prefix = member ? `/${group}/${member}` : `/${group}/`;
  const isPkg =
    path.startsWith("effect/http-api/") ||
    path.startsWith("@effect/platform/HttpApi") ||
    path.startsWith("effect/unstable/httpapi/");
  if (!isPkg) return false;
  if (member) return path.endsWith(prefix) || path.endsWith(`/${group}/${group}/${member}`);
  return path.includes(prefix);
};

const isSchemaPath = (path: string | undefined, member: string): boolean =>
  path === `effect/Schema/${member}` || path === `effect/Schema/Schema/${member}`;

const isEmptyImportedPath = (path: string | undefined): boolean => {
  if (!path) return false;
  if (isSchemaPath(path, "Void")) return true;
  return EMPTY_HTTP_PROPS.some(prop => isHttpApiPath(path, "HttpApiSchema", prop));
};

const isExcludedCombinator = (context: RuleContext, raw: AstNode | undefined): boolean => {
  const node = unwrapExpr(raw);
  if (node?.type !== "CallExpression") return false;
  const path = modulePath(context, node.callee);
  return isHttpApiPath(path, "HttpApiSchema", "asNoContent") || isSchemaPath(path, "decodeTo");
};

const hasExcludedArg = (context: RuleContext, args: AstNode[], start: number): boolean => {
  for (let i = start; i < args.length; i += 1) {
    if (isExcludedCombinator(context, args[i])) return true;
  }
  return false;
};

const isEmptyPipe = (context: RuleContext, node: AstNode, visiting: Set<AstNode>): boolean | null => {
  if (node.type !== "CallExpression") return null;
  const callee = unwrapExpr(node.callee);
  if (callee?.type === "MemberExpression" && memberProp(callee) === "pipe") {
    return !hasExcludedArg(context, node.arguments, 0) && isEmptySchema(context, callee.object, visiting);
  }
  if (callee && node.arguments.length >= 1 && isPipeCall(context, callee)) {
    return !hasExcludedArg(context, node.arguments, 1) && isEmptySchema(context, node.arguments[0], visiting);
  }
  return null;
};

const isEmptyCall = (
  context: RuleContext,
  node: Extract<AstNode, { type: "CallExpression" }>,
  visiting: Set<AstNode>
): boolean => {
  const path = modulePath(context, node.callee);
  if (isHttpApiPath(path, "HttpApiSchema", "Empty")) return true;
  if (!isSchemaPath(path, "Union")) return false;
  const arr = resolveArray(context, node.arguments[0]);
  const elements = arr ? arr.arrayNode.elements : node.arguments;
  if (!arr && node.arguments.length < 2) return false;
  return expandEntries(context, elements, {
    reportOverride: arr?.reportOverride ?? null,
    allowSpread: true,
    visiting,
  }).some(entry => entry.empty);
};

const isEmptySchema = (context: RuleContext, raw: AstNode | undefined, visiting: Set<AstNode>): boolean => {
  const node = unwrapExpr(raw);
  if (!node || isExcludedCombinator(context, node)) return false;
  const piped = isEmptyPipe(context, node, visiting);
  if (piped !== null) return piped;
  if (node.type === "CallExpression") return isEmptyCall(context, node, visiting);
  if (node.type === "MemberExpression" || node.type === "Identifier") {
    if (isEmptyImportedPath(modulePath(context, node))) return true;
  }
  if (node.type !== "Identifier") return false;
  const init = directConstInit(context, node);
  if (!init || visiting.has(init)) return false;
  visiting.add(init);
  const empty = isEmptySchema(context, init, visiting);
  visiting.delete(init);
  return empty;
};

type ArrayNode = Extract<AstNode, { type: "ArrayExpression" }>;

const resolveArray = (
  context: RuleContext,
  raw: AstNode | undefined
): { arrayNode: ArrayNode; reportOverride: AstNode | null } | null => {
  const node = unwrapExpr(raw);
  if (node?.type === "ArrayExpression") return { arrayNode: node, reportOverride: null };
  if (node?.type !== "Identifier") return null;
  const init = unwrapExpr(directConstInit(context, node));
  return init?.type === "ArrayExpression" ? { arrayNode: init, reportOverride: node } : null;
};

interface ExpandOptions {
  reportOverride: AstNode | null;
  allowSpread: boolean;
  visiting: Set<AstNode>;
}

const expandEntries = (
  context: RuleContext,
  elements: (AstNode | null)[],
  opts: ExpandOptions
): { empty: boolean; reportNode: AstNode }[] => {
  const { reportOverride, allowSpread, visiting } = opts;
  const entries: { empty: boolean; reportNode: AstNode }[] = [];
  for (const el of elements) {
    if (!el) continue;
    if (el.type === "SpreadElement") {
      const arg = unwrapExpr(el.argument);
      const init = allowSpread && arg?.type === "Identifier" ? unwrapExpr(directConstInit(context, arg)) : undefined;
      if (init?.type === "ArrayExpression") {
        entries.push(
          ...expandEntries(context, init.elements, {
            reportOverride: reportOverride ?? el,
            allowSpread: false,
            visiting,
          })
        );
      } else {
        entries.push({ empty: false, reportNode: reportOverride ?? el });
      }
      continue;
    }
    entries.push({ empty: isEmptySchema(context, el, visiting), reportNode: reportOverride ?? el });
  }
  return entries;
};

const reportOrdering = (
  context: RuleContext,
  elements: (AstNode | null)[],
  reportOverride: AstNode | null,
  label: string
): void => {
  const entries = expandEntries(context, elements, { reportOverride, allowSpread: true, visiting: new Set() });
  if (entries.length < 2) return;
  let lastNonEmpty = -1;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (!entries[i]?.empty) {
      lastNonEmpty = i;
      break;
    }
  }
  if (lastNonEmpty <= 0) return;

  const reported = new Set<AstNode>();
  for (let i = 0; i < lastNonEmpty; i += 1) {
    const entry = entries[i];
    if (!entry?.empty || reported.has(entry.reportNode)) continue;
    reported.add(entry.reportNode);
    context.report({
      node: entry.reportNode,
      message: `Place empty/void schemas last in ${label}: empty schemas match any value and shadow subsequent schemas.`,
    });
  }
};

const checkSchemaList = (context: RuleContext, raw: AstNode | undefined, label: string): void => {
  const resolved = resolveArray(context, raw);
  if (resolved) reportOrdering(context, resolved.arrayNode.elements, resolved.reportOverride, label);
};

const checkOptions = (
  context: RuleContext,
  raw: AstNode | undefined,
  allowedKeys: ReadonlySet<string>,
  label: string
): void => {
  const obj = unwrapExpr(raw);
  if (obj?.type !== "ObjectExpression") return;
  for (const prop of obj.properties) {
    if (prop.type !== "Property") continue;
    const key = propertyKeyName(prop);
    if (allowedKeys.has(key)) checkSchemaList(context, prop.value, `${label} \`${key}\``);
  }
};

const isMiddlewareService = (context: RuleContext, callee: AstNode): boolean => {
  const target = unwrapExpr(callee);
  if (!target) return false;
  if (isHttpApiPath(modulePath(context, target), "HttpApiMiddleware", "Service")) return true;
  return (
    target.type === "CallExpression" &&
    isHttpApiPath(modulePath(context, target.callee), "HttpApiMiddleware", "Service")
  );
};

export const httpApiEmptySchemaLast: Rule = problem(
  "Require empty/void schemas (HttpApiSchema.Empty/NoContent/Created/Accepted, Schema.Void) to appear last in HttpApi and Schema.Union arrays.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "Empty", "NoContent", "Created", "Accepted", "Void");
        },
        CallExpression(node) {
          const path = modulePath(context, node.callee);
          if (isSchemaPath(path, "Union")) {
            const resolved = resolveArray(context, node.arguments[0]);
            if (resolved)
              reportOrdering(context, resolved.arrayNode.elements, resolved.reportOverride, "`Schema.Union`");
            else if (node.arguments.length >= 2) reportOrdering(context, node.arguments, null, "`Schema.Union`");
            return;
          }
          if (isHttpApiPath(path, "HttpApiEndpoint")) {
            checkOptions(context, node.arguments[2], ENDPOINT_LIST_KEYS, "`HttpApiEndpoint`");
            return;
          }
          if (isMiddlewareService(context, node.callee)) {
            checkOptions(context, node.arguments[1], MIDDLEWARE_LIST_KEYS, "`HttpApiMiddleware.Service`");
          }
        },
      };
    },
  }
);
