import { gate, problem } from "../../../lib/ast.js";
import { swapSameModuleCallFix } from "../../../lib/fix.js";
import type { Rule } from "../../../lib/types.js";
import { isPgCoreSource, resolveImport } from "./shared.js";

export const preferJsonbOverJson: Rule = problem(
  "Disallow PostgreSQL `json()` columns in favor of `jsonb()` for faster queries and GIN indexing.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(context, "drizzle-orm/pg-core") && gate(context, "json");
        },
        CallExpression(node) {
          const origin = resolveImport(context, node.callee);
          if (!origin || !isPgCoreSource(origin.source) || origin.imported !== "json") return;
          const fix = swapSameModuleCallFix(context, node.callee, "jsonb");
          context.report({
            node,
            message:
              "Prefer `jsonb()` over `json()` in PostgreSQL — `jsonb` stores decomposed binary JSON, queries faster, and supports GIN indexes.",
            ...(fix ? { fix } : {}),
          });
        },
      };
    },
  }
);
