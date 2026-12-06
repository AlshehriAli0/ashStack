import {
  ancestors,
  bindingOf,
  gate,
  isFunctionNode,
  memberProp,
  problem,
  staticString,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, Variable } from "../../../lib/types.js";
import { walkFluentChain } from "./shared.js";

const QUERY_ROOTS = new Set([
  "select",
  "selectDistinct",
  "selectDistinctOn",
  "insert",
  "update",
  "delete",
  "findMany",
  "findFirst",
]);

const isDrizzleQueryChain = (raw: AstNode): boolean => {
  let current = unwrapExpr(raw);
  while (current?.type === "CallExpression") {
    const callee = unwrapExpr(current.callee);
    if (callee?.type !== "MemberExpression") return false;
    if (QUERY_ROOTS.has(memberProp(callee))) return true;
    current = unwrapExpr(callee.object);
  }
  return false;
};

const enclosingFunction = (node: AstNode): AstNode | null => {
  for (const anc of ancestors(node)) {
    if (isFunctionNode(anc)) return anc;
  }
  return null;
};

const isExecutedInSameFunction = (node: AstNode, fn: AstNode, variable: Variable | undefined): boolean => {
  if (walkFluentChain(node).some(step => step.method === "execute")) return true;
  if (!variable) return false;
  for (const ref of variable.references) {
    if (ref.identifier === variable.defs[0]?.name) continue;
    const refParent = ref.identifier.parent;
    if (
      refParent.type !== "MemberExpression" ||
      refParent.object !== ref.identifier ||
      memberProp(refParent) !== "execute"
    ) {
      continue;
    }
    if (enclosingFunction(ref.identifier) === fn) return true;
  }
  return false;
};

export const noPrepareInFunction: Rule = problem(
  "Disallow preparing and executing Drizzle prepared statements per call inside a function, empty statement names, or duplicate `.prepare()` names in the same file.",
  {
    createOnce(context) {
      let seenNames = new Set<string>();
      return {
        before() {
          if (!gate(context, ".prepare(")) return false;
          seenNames = new Set();
          return true;
        },
        CallExpression(node) {
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression" || memberProp(callee) !== "prepare") return;
          if (!isDrizzleQueryChain(callee.object)) return;

          const name = staticString(node.arguments[0]);
          if (name === "") {
            context.report({
              node: node.arguments[0] ?? node,
              message: "Pass a non-empty unique name to `.prepare(name)`.",
            });
          } else if (name !== undefined) {
            if (seenNames.has(name)) {
              context.report({
                node: node.arguments[0] ?? node,
                message: `Duplicate Drizzle prepared statement name \`"${name}"\` in this file. Give each \`.prepare()\` statement a unique name.`,
              });
            } else {
              seenNames.add(name);
            }
          }

          const fn = enclosingFunction(node);
          if (!fn) return;
          const decl = node.parent.type === "VariableDeclarator" && node.parent.init === node ? node.parent : null;
          const variable = decl?.id.type === "Identifier" ? bindingOf(context, decl.id) : undefined;
          if (!isExecutedInSameFunction(node, fn, variable)) return;

          context.report({
            node,
            message:
              "Do not call `.prepare()` and `.execute()` inside the same function — it re-prepares the statement on every call. Hoist `.prepare()` to module scope and call `.execute()` inside the function.",
          });
        },
      };
    },
  }
);
