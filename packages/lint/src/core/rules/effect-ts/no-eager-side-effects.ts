import { problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { effectMethod, globalPath } from "./shared.js";

const EAGER = new Set(["succeed", "fail", "die"]);
const SIDE_EFFECTS = new Set([
  "fetch",
  "JSON.parse",
  "setTimeout",
  "setInterval",
  "Promise.all",
  "Promise.allSettled",
  "Promise.any",
  "Promise.race",
  "Promise.reject",
  "Promise.resolve",
]);

export const noEagerSideEffects: Rule = problem(
  "Keep direct Promise creation, network calls, timers, and throwing JSON parsing out of eager Effect constructors.",
  {
    createOnce(context) {
      return {
        CallExpression(node) {
          if (!EAGER.has(effectMethod(context, node) ?? "")) return;
          const [value] = node.arguments;
          if (value?.type !== "CallExpression" && value?.type !== "NewExpression") return;
          const operation = globalPath(context, value.callee);
          const createsPromise = value.type === "NewExpression" && operation === "Promise";
          if (!createsPromise && !SIDE_EFFECTS.has(operation ?? "")) return;

          context.report({
            node: value,
            message:
              "This expression runs before the Effect. Defer the work with an Effect constructor and handle failures in its error channel.",
          });
        },
      };
    },
  }
);
