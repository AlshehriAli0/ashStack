import { problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { effectMethod } from "./shared.js";

export const noDetachedFork: Rule = problem(
  "Disallow explicitly detached fibers. Tie background work to a parent fiber or scope.",
  {
    meta: { defaultOff: true },
    createOnce(context) {
      return {
        CallExpression(node) {
          const method = effectMethod(context, node);
          if (method !== "forkDetach" && method !== "forkDaemon") return;
          context.report({
            node,
            message:
              "This fiber can outlive its parent. Prefer a child or scoped fiber, or document the detached lifecycle.",
          });
        },
      };
    },
  }
);
