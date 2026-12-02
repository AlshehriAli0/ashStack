import { FUNCTION_TYPES, hasAncestor, problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { effectMethod } from "./shared.js";

const RUNNERS = new Set([
  "runCallback",
  "runCallbackWith",
  "runFork",
  "runForkWith",
  "runPromise",
  "runPromiseWith",
  "runPromiseExit",
  "runPromiseExitWith",
  "runSync",
  "runSyncWith",
  "runSyncExit",
  "runSyncExitWith",
]);

export const noModuleScopeRun: Rule = problem(
  "Disallow direct Effect runtime calls at module scope. Allow startup files through ordinary Oxlint file overrides.",
  {
    meta: { defaultOff: true },
    createOnce(context) {
      return {
        CallExpression(node) {
          const method = effectMethod(context, node);
          if (!RUNNERS.has(method ?? "")) return;
          if (method?.endsWith("With") && (node.parent.type !== "CallExpression" || node.parent.callee !== node))
            return;
          if (hasAncestor(node, parent => FUNCTION_TYPES.has(parent.type) || parent.type === "PropertyDefinition"))
            return;
          context.report({
            node,
            message:
              "This starts the Effect when this module loads. Export the Effect and run it at the application boundary.",
          });
        },
      };
    },
  }
);
