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

const STATEFUL_FLAGS = /[gy]/;
const STATEMENT_LISTS = new Set(["Program", "BlockStatement", "StaticBlock", "SwitchCase"]);

const enclosingFunction = (node: AstNode): AstNode | null => {
  let current = node.parent;
  while (current && !FUNCTION_TYPES.has(current.type) && current.type !== "Program") {
    current = current.parent;
  }
  return current ?? null;
};

const singleDeclarator = (variable: Variable | undefined) => {
  if (!variable || variable.defs.length !== 1) return null;
  const [def] = variable.defs;
  if (def?.type !== "Variable" || def.node.type !== "VariableDeclarator" || def.node.id !== def.name) return null;
  return { name: def.name, init: def.node.init ?? undefined };
};

const flagsAreStateful = (context: RuleContext, raw: AstNode | undefined, visiting: Set<Variable>): boolean => {
  const node = unwrapExpr(raw);
  const literal = staticString(node);
  if (literal !== undefined) return STATEFUL_FLAGS.test(literal);
  if (node?.type === "Identifier") {
    const value = staticString(constInit(bindingOf(context, node)));
    return value !== undefined && STATEFUL_FLAGS.test(value);
  }
  if (node?.type === "MemberExpression" && memberProp(node) === "flags") {
    return exprIsStateful(context, node.object, visiting);
  }
  return false;
};

const exprIsStateful = (context: RuleContext, raw: AstNode | undefined, visiting: Set<Variable>): boolean => {
  const node = unwrapExpr(raw);
  if (!node) return false;
  if (node.type === "Literal" && "regex" in node) return STATEFUL_FLAGS.test(node.regex.flags);
  if (node.type === "Identifier") {
    const variable = bindingOf(context, node);
    const def = singleDeclarator(variable);
    if (!variable || !def || visiting.has(variable)) return false;
    visiting.add(variable);
    const stateful = exprIsStateful(context, def.init, visiting);
    visiting.delete(variable);
    return stateful;
  }
  if (node.type !== "NewExpression" && node.type !== "CallExpression") return false;
  const callee = unwrapExpr(node.callee);
  if (callee?.type !== "Identifier" || callee.name !== "RegExp" || isShadowed(context, callee)) return false;
  const [source, flags] = node.arguments;
  return flags ? flagsAreStateful(context, flags, visiting) : exprIsStateful(context, source, visiting);
};

interface PendingCall {
  node: AstNode;
  callee: AstNode;
  obj: Extract<AstNode, { type: "Identifier" }>;
  method: string;
}

interface PendingReset {
  variable: Variable;
  block: AstNode;
  pos: number;
}

const resetBlockOf = (node: Extract<AstNode, { type: "AssignmentExpression" }>): AstNode | null => {
  if (node.parent.type === "ForStatement" && node.parent.init === node) return node.parent;
  if (node.parent.type !== "ExpressionStatement") return null;
  const block = node.parent.parent;
  return STATEMENT_LISTS.has(block.type) ? block : null;
};

const isDominatedByReset = (
  call: AstNode,
  callFn: AstNode | null,
  resets: PendingReset[],
  variable: Variable
): boolean => {
  const callPos = call.range[0];
  for (let current = call.parent; current && current !== callFn; current = current.parent) {
    if (resets.some(reset => reset.variable === variable && reset.block === current && reset.pos < callPos)) {
      return true;
    }
  }
  return false;
};

export const noUnguardedStatefulRegexp: Rule = problem(
  "Require resetting `lastIndex` before calling `.test()` or `.exec()` on a shared `/g` or `/y` RegExp so alternating calls cannot silently miss matches.",
  {
    createOnce(context) {
      let calls: PendingCall[] = [];
      let resets: PendingReset[] = [];

      const reportUnguarded = (): void => {
        for (const call of calls) {
          const variable = bindingOf(context, call.obj);
          const def = singleDeclarator(variable);
          if (!variable || !def) continue;
          const callFn = enclosingFunction(call.node);
          if (callFn === enclosingFunction(def.name)) continue;
          if (resets.length > 0 && isDominatedByReset(call.node, callFn, resets, variable)) continue;
          if (!exprIsStateful(context, def.init, new Set([variable]))) continue;
          context.report({
            node: call.callee,
            message: `\`${call.obj.name}\` is a shared \`/g\` or \`/y\` RegExp, so \`.${call.method}()\` resumes from the previous call's \`lastIndex\`. Set \`${call.obj.name}.lastIndex = 0\` first in this function, or clone it locally with \`new RegExp(${call.obj.name}.source, ${call.obj.name}.flags)\`.`,
          });
        }
      };

      return {
        before() {
          calls = [];
          resets = [];
          return gate(context, "test", "exec");
        },
        AssignmentExpression(node) {
          if (node.operator !== "=") return;
          const block = resetBlockOf(node);
          if (!block) return;
          const left = unwrapExpr(node.left);
          if (left?.type !== "MemberExpression" || memberProp(left) !== "lastIndex") return;
          const obj = unwrapExpr(left.object);
          if (obj?.type !== "Identifier") return;
          const variable = bindingOf(context, obj);
          if (variable) resets.push({ variable, block, pos: node.range[0] });
        },
        CallExpression(node) {
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression") return;
          const method = memberProp(callee);
          if (method !== "test" && method !== "exec") return;
          const obj = unwrapExpr(callee.object);
          if (obj?.type === "Identifier") calls.push({ node, callee, obj, method });
        },
        "Program:exit": reportUnguarded,
      };
    },
  }
);
