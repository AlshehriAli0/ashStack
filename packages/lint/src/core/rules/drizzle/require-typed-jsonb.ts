import { gate, problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { isDrizzleCoreSource, isLooseTypeNode, isPgCoreSource, resolveImport, walkFluentChain } from "./shared.js";

export const requireTypedJsonb: Rule = problem(
  "Require a concrete `.$type<T>()` annotation on Drizzle `jsonb()` / `json()` columns and disallow loose types (`unknown`, `any`, `object`, `Record<string, unknown>`).",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "jsonb", "json");
        },
        CallExpression(node) {
          const origin = resolveImport(context, node.callee);
          if (!origin || !isDrizzleCoreSource(origin.source)) return;
          if (origin.imported !== "jsonb" && !(origin.imported === "json" && !isPgCoreSource(origin.source))) return;

          const typeStep = walkFluentChain(node).find(step => step.method === "$type");
          if (!typeStep) {
            context.report({
              node,
              message: `Add a concrete \`.$type<MyShape>()\` to \`${origin.imported}()\` so this column is not inferred as \`unknown\`.`,
            });
            return;
          }

          const typeArg = typeStep.call.typeArguments?.params[0];
          if (!isLooseTypeNode(typeArg)) return;
          context.report({
            node: typeArg ?? typeStep.call,
            message:
              "Use a concrete type or interface in `.$type<...>()` instead of a loose type (`unknown`, `any`, `object`, `{}`, or `Record<string, unknown>`).",
          });
        },
      };
    },
  }
);
