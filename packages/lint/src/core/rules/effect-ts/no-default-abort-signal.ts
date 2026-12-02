import { problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { promiseThunk } from "./shared.js";

export const noDefaultAbortSignal: Rule = problem(
  "Declare the AbortSignal parameter of an Effect.promise or Effect.tryPromise callback without a default or rest parameter.",
  {
    createOnce(context) {
      return {
        CallExpression(node) {
          const signal = promiseThunk(context, node)?.params[0];
          if (signal?.type !== "AssignmentPattern" && signal?.type !== "RestElement") return;
          context.report({
            node: signal,
            message:
              "Declare a plain first parameter. A default or rest parameter makes the thunk's length zero, so Effect supplies no AbortSignal.",
          });
        },
      };
    },
  }
);
