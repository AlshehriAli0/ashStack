import { problem } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { effectBody, effectMethod, effectOption, inlineFunction } from "./shared.js";

const SYNC_THUNKS = new Set(["suspend", "failSync", "dieSync"]);

const reportAsync = (context: RuleContext, callback: AstNode | null | undefined, message: string): void => {
  if (inlineFunction(callback) && callback.async) context.report({ node: callback, message });
};

export const noAsyncEffectCallback: Rule = problem(
  "Keep Effect.try, suspend, failSync, dieSync, generator bodies, and error mappers synchronous.",
  {
    createOnce(context) {
      return {
        CallExpression(node) {
          const method = effectMethod(context, node);
          const [first] = node.arguments;
          if (method === "try" || method === "tryPromise") {
            reportAsync(
              context,
              effectOption(first, "catch"),
              "Return an error value synchronously from catch. Run asynchronous recovery with an Effect error handler."
            );
            if (method === "try") {
              reportAsync(
                context,
                effectOption(first, "try") ?? first,
                "Use Effect.tryPromise for a Promise-returning computation."
              );
            }
            return;
          }

          reportAsync(
            context,
            SYNC_THUNKS.has(method ?? "") ? first : effectBody(context, node),
            "Use a synchronous callback here. Lift Promise work with Effect.tryPromise or Effect.promise."
          );
        },
      };
    },
  }
);
