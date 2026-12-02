import { problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { effectMethod } from "./shared.js";

export const noEmptyRetryPolicy: Rule = problem(
  "Disallow an empty Effect.retry policy, which retries typed failures indefinitely without delay.",
  {
    createOnce(context) {
      return {
        CallExpression(node) {
          if (effectMethod(context, node) !== "retry") return;
          const policy = node.arguments.at(-1);
          if (policy?.type !== "ObjectExpression" || policy.properties.length > 0) return;
          context.report({
            node: policy,
            message: "Give Effect.retry a deliberate policy, such as a bounded schedule or an explicit retry count.",
          });
        },
      };
    },
  }
);
