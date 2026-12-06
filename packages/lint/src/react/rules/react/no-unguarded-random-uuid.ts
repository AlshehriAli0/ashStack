import {
  bindingOf,
  constInit,
  FUNCTION_TYPES,
  gate,
  isShadowed,
  memberProp,
  problem,
  staticString,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext, Variable } from "../../../lib/types.js";

const GLOBAL_HOSTS = new Set(["globalThis", "window", "self"]);
const EXIT_STMTS = new Set(["ReturnStatement", "ThrowStatement", "BreakStatement", "ContinueStatement"]);
const EQUALITY_OPS = new Set(["===", "=="]);
const INEQUALITY_OPS = new Set(["!==", "!="]);

const MESSAGE =
  "Direct `crypto.randomUUID()` throws in non-SecureContext HTTP origins and opaque-origin iframes. Guard with `typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'` and a fallback, or use `crypto.getRandomValues()`.";

const isGlobalHost = (context: RuleContext, raw: AstNode | undefined): boolean => {
  const host = unwrapExpr(raw);
  return host?.type === "Identifier" && GLOBAL_HOSTS.has(host.name) && !isShadowed(context, host);
};

const isWebCrypto = (context: RuleContext, raw: AstNode | undefined, visiting?: Set<Variable>): boolean => {
  const node = unwrapExpr(raw);
  if (node?.type === "Identifier") {
    const variable = bindingOf(context, node);
    if (!variable || variable.defs.length === 0) return node.name === "crypto";
    const init = constInit(variable);
    if (!init || visiting?.has(variable)) return false;
    const seen = visiting ?? new Set<Variable>();
    seen.add(variable);
    const aliased = isWebCrypto(context, init, seen);
    seen.delete(variable);
    return aliased;
  }
  return node?.type === "MemberExpression" && memberProp(node) === "crypto" && isGlobalHost(context, node.object);
};

const isRandomUuidMember = (context: RuleContext, raw: AstNode | undefined): boolean => {
  const node = unwrapExpr(raw);
  return node?.type === "MemberExpression" && memberProp(node) === "randomUUID" && isWebCrypto(context, node.object);
};

const equalitySign = (op: string): number => {
  if (EQUALITY_OPS.has(op)) return 1;
  return INEQUALITY_OPS.has(op) ? -1 : 0;
};

const comparePolarity = (context: RuleContext, op: string, lhs: AstNode, rhs: AstNode): number => {
  const sign = equalitySign(op);
  if (sign === 0) return 0;
  const left = unwrapExpr(lhs);
  if (left?.type === "UnaryExpression" && left.operator === "typeof" && isRandomUuidMember(context, left.argument)) {
    const label = staticString(rhs);
    if (label === "function") return sign;
    return label === "undefined" ? -sign : 0;
  }
  if (!isRandomUuidMember(context, lhs)) return 0;
  const right = unwrapExpr(rhs);
  if (right?.type === "Identifier" && right.name === "undefined" && !isShadowed(context, right)) return -sign;
  const isLoose = op === "==" || op === "!=";
  if (isLoose && right?.type === "Literal" && right.value === null) return -sign;
  return 0;
};

const checkLogical = (
  context: RuleContext,
  node: Extract<AstNode, { type: "LogicalExpression" }>,
  wantTruthy: boolean,
  visiting: Set<Variable>
): boolean => {
  const orOp = wantTruthy ? "&&" : "||";
  const andOp = wantTruthy ? "||" : "&&";
  if (node.operator === orOp) {
    return (
      checkCondition(context, node.left, wantTruthy, visiting) ||
      checkCondition(context, node.right, wantTruthy, visiting)
    );
  }
  return (
    node.operator === andOp &&
    checkCondition(context, node.left, wantTruthy, visiting) &&
    checkCondition(context, node.right, wantTruthy, visiting)
  );
};

const checkBinary = (
  context: RuleContext,
  node: Extract<AstNode, { type: "BinaryExpression" }>,
  wantTruthy: boolean
): boolean => {
  const p =
    comparePolarity(context, node.operator, node.left, node.right) ||
    comparePolarity(context, node.operator, node.right, node.left);
  if (p !== 0) return wantTruthy ? p > 0 : p < 0;
  return (
    wantTruthy && node.operator === "in" && staticString(node.left) === "randomUUID" && isWebCrypto(context, node.right)
  );
};

const checkCondition = (
  context: RuleContext,
  raw: AstNode | undefined,
  wantTruthy: boolean,
  visiting: Set<Variable> = new Set()
): boolean => {
  const node = unwrapExpr(raw);
  if (!node) return false;
  if (node.type === "UnaryExpression" && node.operator === "!") {
    return checkCondition(context, node.argument, !wantTruthy, visiting);
  }
  if (node.type === "LogicalExpression") return checkLogical(context, node, wantTruthy, visiting);
  if (node.type === "BinaryExpression") return checkBinary(context, node, wantTruthy);
  if (node.type === "Identifier") {
    const variable = bindingOf(context, node);
    const init = constInit(variable);
    if (!variable || !init || visiting.has(variable)) return false;
    visiting.add(variable);
    const result = checkCondition(context, init, wantTruthy, visiting);
    visiting.delete(variable);
    return result;
  }
  return wantTruthy && isRandomUuidMember(context, node);
};

const alwaysExits = (stmt: AstNode | null | undefined): boolean => {
  if (!stmt) return false;
  if (EXIT_STMTS.has(stmt.type)) return true;
  return stmt.type === "BlockStatement" && alwaysExits(stmt.body.at(-1));
};

const hasPriorExitGuard = (
  context: RuleContext,
  block: Extract<AstNode, { type: "BlockStatement" }>,
  child: AstNode
): boolean => {
  if (child.type === "FunctionDeclaration") return false;
  for (const stmt of block.body) {
    if (stmt === child) return false;
    if (stmt.type === "IfStatement" && alwaysExits(stmt.consequent) && checkCondition(context, stmt.test, false)) {
      return true;
    }
  }
  return false;
};

const isDirectGuard = (context: RuleContext, parent: AstNode, child: AstNode, crossedFn: boolean): boolean => {
  if (parent.type === "TryStatement") return !crossedFn && parent.block === child && parent.handler !== null;
  if (parent.type === "BlockStatement") return hasPriorExitGuard(context, parent, child);
  if (parent.type === "IfStatement" || parent.type === "ConditionalExpression") {
    return parent.consequent === child
      ? checkCondition(context, parent.test, true)
      : parent.alternate === child && checkCondition(context, parent.test, false);
  }
  if (parent.type === "LogicalExpression" && parent.right === child) {
    return parent.operator === "&&"
      ? checkCondition(context, parent.left, true)
      : parent.operator === "||" && checkCondition(context, parent.left, false);
  }
  return false;
};

const isGuarded = (context: RuleContext, node: AstNode): boolean => {
  let current: AstNode = node;
  let crossedFn = false;
  while (current.parent) {
    const { parent } = current;
    if (isDirectGuard(context, parent, current, crossedFn)) return true;
    if (FUNCTION_TYPES.has(parent.type)) crossedFn = true;
    current = parent;
  }
  return false;
};

export const noUnguardedRandomUuid: Rule = problem(
  "Disallow unguarded `crypto.randomUUID()` calls in browser-facing React code where non-SecureContext origins omit it.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "randomUUID") && gate(context, "crypto");
        },
        CallExpression(node) {
          if (node.optional || !isRandomUuidMember(context, node.callee)) return;
          if (!isGuarded(context, node)) context.report({ node, message: MESSAGE });
        },
      };
    },
  }
);
