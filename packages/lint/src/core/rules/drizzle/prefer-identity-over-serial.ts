import { gate, problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { isPgCoreSource, resolveImport } from "./shared.js";

const SERIAL_TYPES = new Set(["serial", "bigserial", "smallserial"]);

export const preferIdentityOverSerial: Rule = problem(
  "Disallow legacy PostgreSQL `serial`, `bigserial`, and `smallserial` columns in favor of identity columns (`.generatedAlwaysAsIdentity()`) or `uuid()`.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "drizzle-orm/pg-core") && gate(context, "serial", "bigserial", "smallserial");
        },
        CallExpression(node) {
          const origin = resolveImport(context, node.callee);
          if (!origin || !isPgCoreSource(origin.source) || !SERIAL_TYPES.has(origin.imported)) return;
          context.report({
            node,
            message: `Avoid legacy PostgreSQL \`${origin.imported}()\`. Use \`integer().generatedAlwaysAsIdentity()\` (or \`bigint\` / \`uuid()\`) instead.`,
          });
        },
      };
    },
  }
);
