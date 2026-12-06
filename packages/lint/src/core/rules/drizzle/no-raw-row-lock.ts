import { ancestors, gate, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";
import { isDrizzleSql } from "./shared.js";

const RAW_LOCK_RE = /\bFOR\s+(?:NO\s+KEY\s+|KEY\s+)?(?:UPDATE|SHARE)\b/i;
const BUILDER_CLAUSES = new Set(["where", "orderBy", "groupBy", "having", "limit", "offset"]);

const enclosingBuilderClause = (node: AstNode): string | null => {
  for (const anc of ancestors(node)) {
    if (anc.type !== "CallExpression") continue;
    const callee = unwrapExpr(anc.callee);
    if (callee?.type !== "MemberExpression") continue;
    const method = memberProp(callee);
    if (method === "execute") return null;
    if (BUILDER_CLAUSES.has(method)) return method;
  }
  return null;
};

export const noRawRowLock: Rule = problem(
  "Disallow raw `FOR UPDATE` / `FOR SHARE` inside `sql` templates passed to Drizzle query builder clauses; use `.for('update')` instead.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "`") && RAW_LOCK_RE.test(context.sourceCode.text);
        },
        TaggedTemplateExpression(node) {
          if (!isDrizzleSql(context, node.tag)) return;
          const text = node.quasi.quasis.map(q => q.value.raw).join(" ");
          if (!RAW_LOCK_RE.test(text)) return;
          const clause = enclosingBuilderClause(node);
          if (!clause) return;
          context.report({
            node,
            message: `Do not embed raw \`FOR UPDATE\` / \`FOR SHARE\` inside \`.${clause}(sql\`...\`)\`. Chain \`.for("update")\` (or \`.for("share")\`) on the query builder instead.`,
          });
        },
      };
    },
  }
);
