import { ancestors, bindingOf, gate, isFunctionNode, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { isDrizzleSql, isTransactionParam, isTransactionType } from "./shared.js";

const GATE_RE = /\b(?:set\s+|set_config\s*\()/i;
const SESSION_SET_RE = /\bSET\s+(?:SESSION\s+)?(?!LOCAL\b)[a-z_][a-z0-9_.]*\s*(?:=|TO\b)/i;
const SESSION_SET_CONFIG_RE = /\bset_config\s*\([^)]*,\s*false\s*\)/i;
const LOCAL_SET_RE = /\bSET\s+LOCAL\b|\bset_config\s*\([^)]*,\s*true\s*\)/i;

const isInTransactionContext = (context: RuleContext, callNode: AstNode, receiver: AstNode): boolean => {
  const target = unwrapExpr(receiver);
  if (target?.type === "Identifier") {
    if (target.name === "tx") return true;
    const def = bindingOf(context, target)?.defs[0];
    if (isTransactionParam(def) || isTransactionType(def?.name.typeAnnotation)) return true;
  }
  for (const anc of ancestors(callNode)) {
    if (!isFunctionNode(anc)) continue;
    const { parent } = anc;
    if (parent.type !== "CallExpression" || parent.arguments[0] !== anc) continue;
    const callee = unwrapExpr(parent.callee);
    if (callee?.type === "MemberExpression" && memberProp(callee) === "transaction") return true;
  }
  return false;
};

export const noUnsafeRlsSessionSet: Rule = problem(
  "Disallow session-level `SET` / `set_config(..., false)` (which leaks tenant/session state across pooled connections) and non-transactional `SET LOCAL` / `set_config(..., true)`.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, ".execute(") && GATE_RE.test(context.sourceCode.text);
        },
        CallExpression(node) {
          if (node.arguments.length === 0) return;
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression" || memberProp(callee) !== "execute") return;
          const arg = unwrapExpr(node.arguments[0]);
          if (arg?.type !== "TaggedTemplateExpression" || !isDrizzleSql(context, arg.tag)) return;

          const text = arg.quasi.quasis.map(q => q.value.raw).join(" $1 ");
          if (SESSION_SET_RE.test(text) || SESSION_SET_CONFIG_RE.test(text)) {
            context.report({
              node: arg,
              message:
                "Do not run session-level `SET` or `set_config(..., false)` — it leaks session/RLS state onto reused pooled connections. Use `SET LOCAL` or `set_config(..., true)` inside `db.transaction(async (tx) => ...)`.",
            });
            return;
          }
          if (LOCAL_SET_RE.test(text) && !isInTransactionContext(context, node, callee.object)) {
            context.report({
              node: arg,
              message:
                "`SET LOCAL` / `set_config(..., true)` outside a transaction resets immediately after the statement finishes. Run it on `tx` inside `db.transaction(async (tx) => ...)`.",
            });
          }
        },
      };
    },
  }
);
