import { gate, problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { isDrizzleSql, walkFluentChain } from "./shared.js";

const AGG_RE = /\b(?:count|sum|avg)\s*\(/i;
const NUMERIC_CAST_RE =
  /::\s*(?:smallint|int2|int|int4|integer|real|float4|float8|double\s+precision)\b|\bcast\s*\([\s\S]+?\bas\s+(?:smallint|int2|int|int4|integer|real|float4|float8|double\s+precision)\b/i;

export const noUnmappedSqlAggregate: Rule = problem(
  "Disallow `sql<number>` with `count()`, `sum()`, or `avg()` without `.mapWith(Number)` or an integer/float SQL cast, because PostgreSQL returns them as strings at runtime.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(context, "<number>") && AGG_RE.test(context.sourceCode.text);
        },
        TaggedTemplateExpression(node) {
          const typeParams = node.typeArguments?.params;
          if (typeParams?.length !== 1 || typeParams[0]?.type !== "TSNumberKeyword") return;
          if (!isDrizzleSql(context, node.tag)) return;

          const text = node.quasi.quasis.map(q => q.value.raw).join(" ");
          if (!AGG_RE.test(text) || NUMERIC_CAST_RE.test(text)) return;

          if (walkFluentChain(node).some(step => step.method === "mapWith")) return;

          context.report({
            node,
            message:
              "PostgreSQL returns `count`/`sum`/`avg` as a string at runtime despite `sql<number>`. Chain `.mapWith(Number)`, use Drizzle's `count()` helper, or cast in SQL (e.g. `::int`).",
            fix: fixer => fixer.insertTextAfter(node, ".mapWith(Number)"),
          });
        },
      };
    },
  }
);
