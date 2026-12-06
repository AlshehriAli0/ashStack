import { ancestors, gate, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";

const LOOP_TYPES = new Set(["ForStatement", "ForOfStatement", "ForInStatement", "WhileStatement", "DoWhileStatement"]);

const hasEarlierWhereInChain = (raw: AstNode): boolean => {
  let current = unwrapExpr(raw);
  while (current?.type === "CallExpression") {
    const callee = unwrapExpr(current.callee);
    if (callee?.type !== "MemberExpression") return false;
    if (memberProp(callee) === "where") return true;
    current = unwrapExpr(callee.object);
  }
  return false;
};

const isSelfWhereReassignInLoop = (node: AstNode, receiver: AstNode): boolean => {
  const target = unwrapExpr(receiver);
  if (target?.type !== "Identifier") return false;
  const { parent } = node;
  if (parent?.type !== "AssignmentExpression" || parent.right !== node) return false;
  if (parent.left.type !== "Identifier" || parent.left.name !== target.name) return false;
  for (const anc of ancestors(parent)) {
    if (LOOP_TYPES.has(anc.type)) return true;
    if (
      anc.type === "FunctionDeclaration" ||
      anc.type === "FunctionExpression" ||
      anc.type === "ArrowFunctionExpression"
    ) {
      return false;
    }
  }
  return false;
};

export const noChainedWhere: Rule = problem(
  "Disallow chaining multiple `.where()` calls on the same Drizzle query (or reassigning `q = q.where(...)` in a loop), which silently overwrites earlier conditions.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, ".where(");
        },
        CallExpression(node) {
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression" || memberProp(callee) !== "where") return;
          if (hasEarlierWhereInChain(callee.object)) {
            context.report({
              node,
              message:
                "Do not chain multiple `.where()` calls on the same Drizzle query — the later `.where()` silently replaces the earlier one. Combine conditions with `and(...)`.",
            });
            return;
          }
          if (isSelfWhereReassignInLoop(node, callee.object)) {
            context.report({
              node,
              message:
                "Do not reassign `.where()` inside a loop — each call overwrites the previous condition. Collect conditions in an array and pass `and(...conditions)` once.",
            });
          }
        },
      };
    },
  }
);
