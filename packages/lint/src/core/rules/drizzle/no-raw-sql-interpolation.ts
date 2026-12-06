import { gate, memberProp, problem, staticString, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";
import { isDrizzleSql } from "./shared.js";

/** Return the index right after a `--` or `/*` SQL comment starting at `i`, `-1` if no comment, or `raw.length` if unterminated. */
const skipSqlComment = (raw: string, i: number): number => {
  const ch = raw[i];
  const next = raw[i + 1];
  if (ch === "-" && next === "-") {
    const nl = raw.indexOf("\n", i + 2);
    return nl === -1 ? raw.length : nl;
  }
  if (ch === "/" && next === "*") {
    const end = raw.indexOf("*/", i + 2);
    return end === -1 ? raw.length : end + 1;
  }
  return -1;
};

/** Track single-quoted SQL string state across a template quasi, ignoring SQL `--` and `/*` comments. */
const advanceSqlQuoteState = (raw: string, initialInQuote: boolean): boolean => {
  let inQuote = initialInQuote;
  for (let i = 0; i < raw.length; i += 1) {
    if (!inQuote) {
      const skipped = skipSqlComment(raw, i);
      if (skipped !== -1) {
        i = skipped;
        continue;
      }
    }
    if (raw[i] !== "'") continue;
    if (inQuote && raw[i + 1] === "'") {
      i += 1;
      continue;
    }
    inQuote = !inQuote;
  }
  return inQuote;
};

const findQuotedInterpolation = (quasi: Extract<AstNode, { type: "TemplateLiteral" }>): AstNode | null => {
  if (quasi.expressions.length === 0) return null;
  let inQuote = false;
  for (let i = 0; i < quasi.expressions.length; i += 1) {
    inQuote = advanceSqlQuoteState(quasi.quasis[i]?.value.raw ?? "", inQuote);
    if (inQuote) return quasi.expressions[i] ?? null;
  }
  return null;
};

export const noRawSqlInterpolation: Rule = problem(
  "Disallow dynamic expressions inside `sql.raw()` and interpolated placeholders inside single-quoted SQL string literals.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, ".raw(", "`");
        },
        CallExpression(node) {
          if (node.arguments.length === 0) return;
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression" || memberProp(callee) !== "raw") return;
          if (!isDrizzleSql(context, callee.object)) return;
          const [arg] = node.arguments;
          if (staticString(arg) !== undefined) return;
          context.report({
            node: arg ?? node,
            message:
              "Do not pass dynamic values or interpolated strings to `sql.raw()`. Use a parameterized `sql` tagged template (or `sql.identifier()` for SQL identifiers) to prevent SQL injection.",
          });
        },
        TaggedTemplateExpression(node) {
          if (node.quasi.expressions.length === 0 || !isDrizzleSql(context, node.tag)) return;
          const quoted = findQuotedInterpolation(node.quasi);
          if (!quoted) return;
          context.report({
            node: quoted,
            message:
              "Do not wrap a `sql` template interpolation in single quotes — Drizzle parameterizes interpolated values as bind parameters, which inside quotes become literal text.",
          });
        },
      };
    },
  }
);
