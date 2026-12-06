import {
  ancestors,
  bindingOf,
  gate,
  isFunctionNode,
  memberProp,
  problem,
  propertyKeyName,
  typeRefName,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext, Variable } from "../../../lib/types.js";
import { directConstInit, effectMethod, isPipeCall, modulePath } from "./shared.js";

const RAW_BODY_PROPS = new Set(["json", "text", "arrayBuffer", "urlParamsBody", "multipart", "multipartStream"]);
const SCHEMA_BODY_FNS = new Set([
  "schemaBodyJson",
  "schemaBodyUrlParams",
  "schemaBodyForm",
  "schemaBodyFormJson",
  "schemaBodyMultipart",
]);
const HANDLE_METHODS = new Set(["handle", "handleRaw"]);
const CHAIN_METHODS = new Set(["flatMap", "andThen", "map"]);
const SERVICE_USE_METHODS = new Set(["use", "useSync"]);
const PROVIDE_METHODS = new Set(["provideService", "provideServiceEffect"]);

const isHttpImport = (path: string | undefined, target: string): boolean => {
  if (!path) return false;
  const isPkg =
    path.startsWith("effect/http/") || path.startsWith("@effect/platform/") || path.startsWith("effect/unstable/http/");
  return isPkg && (path.endsWith(`/${target}`) || path.endsWith(`/${target}/${target}`));
};

const isMaxBodySizeTag = (context: RuleContext, raw: AstNode | undefined): boolean => {
  const node = unwrapExpr(raw);
  return !!node && isHttpImport(modulePath(context, node), "MaxBodySize");
};

const isProvideMaxBodySize = (context: RuleContext, call: AstNode | undefined): boolean => {
  if (call?.type !== "CallExpression") return false;
  const method = effectMethod(context, call);
  if (!method || !PROVIDE_METHODS.has(method)) return false;
  return isMaxBodySizeTag(context, call.arguments[0]) || isMaxBodySizeTag(context, call.arguments[1]);
};

const hasProvideAfter = (context: RuleContext, args: AstNode[], start: number): boolean => {
  for (let i = start; i < args.length; i += 1) {
    if (isProvideMaxBodySize(context, args[i])) return true;
  }
  return false;
};

const providesInPipe = (
  context: RuleContext,
  prev: AstNode,
  pipeCall: Extract<AstNode, { type: "CallExpression" }>
): boolean => {
  const callee = unwrapExpr(pipeCall.callee);
  if (callee?.type === "MemberExpression" && memberProp(callee) === "pipe") {
    if (prev === pipeCall.callee) return hasProvideAfter(context, pipeCall.arguments, 0);
    const idx = pipeCall.arguments.findIndex(arg => arg === prev);
    return idx >= 0 && hasProvideAfter(context, pipeCall.arguments, idx + 1);
  }
  if (callee && isPipeCall(context, callee)) {
    const idx = pipeCall.arguments.findIndex(arg => arg === prev);
    return idx >= 0 && hasProvideAfter(context, pipeCall.arguments, idx + 1);
  }
  return false;
};

const hasEnclosingMaxBodySize = (context: RuleContext, node: AstNode): boolean => {
  let prev = node;
  for (const current of ancestors(node)) {
    if (current.type === "CallExpression") {
      if (isProvideMaxBodySize(context, current)) return true;
      if (providesInPipe(context, prev, current)) return true;
    }
    prev = current;
  }
  return false;
};

const isHttpServerRequestTag = (context: RuleContext, raw: AstNode | undefined): boolean => {
  const node = unwrapExpr(raw);
  return !!node && isHttpImport(modulePath(context, node), "HttpServerRequest");
};

const isHandleCallback = (fnNode: AstNode): boolean => {
  const { parent } = fnNode;
  if (parent?.type !== "CallExpression" || parent.arguments[1] !== fnNode) return false;
  const callee = unwrapExpr(parent.callee);
  return callee?.type === "MemberExpression" && HANDLE_METHODS.has(memberProp(callee));
};

const isChainRequestCallback = (context: RuleContext, fnNode: AstNode): boolean => {
  const { parent } = fnNode;
  if (parent?.type !== "CallExpression") return false;
  const callee = unwrapExpr(parent.callee);
  if (callee?.type !== "MemberExpression") return false;
  const prop = memberProp(callee);
  if (SERVICE_USE_METHODS.has(prop) && parent.arguments[0] === fnNode) {
    return isHttpServerRequestTag(context, callee.object);
  }
  if (!CHAIN_METHODS.has(prop) || effectMethod(context, parent) !== prop) return false;
  return parent.arguments[1] === fnNode && isHttpServerRequestTag(context, parent.arguments[0]);
};

const isHandlerRequestParam = (def: Variable["defs"][number]): boolean => {
  if (def.type !== "Parameter" || !isFunctionNode(def.node) || !isHandleCallback(def.node)) return false;
  const first = def.node.params[0];
  return (
    first?.type === "ObjectPattern" &&
    first.properties.some(
      prop => prop.type === "Property" && prop.value === def.name && propertyKeyName(prop) === "request"
    )
  );
};

const isArgsRequestMember = (context: RuleContext, node: Extract<AstNode, { type: "MemberExpression" }>): boolean => {
  if (memberProp(node) !== "request") return false;
  const obj = unwrapExpr(node.object);
  if (obj?.type !== "Identifier") return false;
  const def = bindingOf(context, obj)?.defs[0];
  return (
    def?.type === "Parameter" &&
    isFunctionNode(def.node) &&
    isHandleCallback(def.node) &&
    def.node.params[0] === def.name
  );
};

const isRequestExpr = (context: RuleContext, raw: AstNode | null | undefined, visiting?: Set<Variable>): boolean => {
  const node = unwrapExpr(raw);
  if (!node) return false;
  if (node.type === "YieldExpression") return isHttpServerRequestTag(context, node.argument ?? undefined);
  if (node.type === "MemberExpression") return isArgsRequestMember(context, node);
  if (node.type !== "Identifier") return false;
  const variable = bindingOf(context, node);
  if (!variable || variable.defs.length !== 1 || visiting?.has(variable)) return false;
  const [def] = variable.defs;
  if (!def) return false;
  if (typeRefName(def.name.typeAnnotation) === "HttpServerRequest" || isHandlerRequestParam(def)) return true;
  if (def.type === "Parameter" && isFunctionNode(def.node) && def.node.params[0] === def.name) {
    return isChainRequestCallback(context, def.node);
  }
  const init = directConstInit(context, node);
  if (!init) return false;
  const seen = visiting ?? new Set<Variable>();
  seen.add(variable);
  const result = isRequestExpr(context, init, seen);
  seen.delete(variable);
  return result;
};

const schemaBodyHost = (context: RuleContext, callee: AstNode): { host: string; fnName: string } | null => {
  const path = modulePath(context, callee);
  if (!path) return null;
  const fnName = path.slice(path.lastIndexOf("/") + 1);
  if (!SCHEMA_BODY_FNS.has(fnName)) return null;
  if (isHttpImport(path, `HttpServerRequest/${fnName}`)) return { host: "HttpServerRequest", fnName };
  if (isHttpImport(path, `HttpIncomingMessage/${fnName}`)) return { host: "HttpIncomingMessage", fnName };
  return null;
};

const bodyMessage = (prop: string, isStream: boolean): string =>
  isStream
    ? `\`request.${prop}\` streams the raw body and bypasses \`HttpIncomingMessage.MaxBodySize\`. Enforce an explicit byte limit while consuming the stream or use a bounded body helper.`
    : `\`request.${prop}\` reads the request body without \`HttpIncomingMessage.MaxBodySize\`. Wrap it with \`Effect.provideService(HttpIncomingMessage.MaxBodySize, limit)\`.`;

export const requireMaxBodySizeOnRawRead: Rule = problem(
  "Require HttpIncomingMessage.MaxBodySize when reading raw HttpServerRequest bodies or calling schemaBody* helpers.",
  {
    createOnce(context) {
      return {
        before() {
          const hasHttp = gate(
            context,
            "effect/http",
            "@effect/platform",
            "effect/unstable/http",
            "HttpServerRequest",
            "HttpIncomingMessage",
            "HttpApi"
          );
          return (
            hasHttp &&
            gate(context, "json", "text", "arrayBuffer", "urlParamsBody", "multipart", "stream", "schemaBody")
          );
        },
        CallExpression(node) {
          const callee = unwrapExpr(node.callee);
          if (!callee || (callee.type !== "MemberExpression" && callee.type !== "Identifier")) return;
          const match = schemaBodyHost(context, callee);
          if (!match || hasEnclosingMaxBodySize(context, node)) return;
          context.report({
            node,
            message: `\`${match.host}.${match.fnName}()\` reads the request body and must provide \`HttpIncomingMessage.MaxBodySize\` (via \`Effect.provideService(HttpIncomingMessage.MaxBodySize, limit)\`).`,
          });
        },
        MemberExpression(node) {
          const prop = memberProp(node);
          const isStream = prop === "stream";
          if (!isStream && !RAW_BODY_PROPS.has(prop)) return;
          if (node.parent.type === "CallExpression" && node.parent.callee === node) return;
          if (!isStream && hasEnclosingMaxBodySize(context, node)) return;
          if (!isRequestExpr(context, node.object)) return;
          context.report({ node, message: bodyMessage(prop, isStream) });
        },
      };
    },
  }
);
