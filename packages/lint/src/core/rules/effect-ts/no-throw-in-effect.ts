import { ancestors, FUNCTION_TYPES, problem } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { effectBody, effectMethod, effectOption, inlineFunction } from "./shared.js";

const callbackKind = (context: RuleContext, callback: AstNode): "generator" | "error mapper" | undefined => {
  if (!inlineFunction(callback)) return undefined;
  const { parent } = callback;
  const isGenerator = callback.type === "FunctionExpression" && callback.generator;
  if (isGenerator && parent.type === "CallExpression" && effectBody(context, parent) === callback) {
    return "generator";
  }

  if (parent.type !== "Property" || parent.parent.type !== "ObjectExpression") return undefined;
  const options = parent.parent;
  const call = options.parent;
  if (call.type !== "CallExpression" || call.arguments[0] !== options) return undefined;

  const method = effectMethod(context, call);
  if ((method === "try" || method === "tryPromise") && effectOption(options, "catch") === callback) {
    return "error mapper";
  }
  return undefined;
};

const uncaughtCallback = (node: AstNode): AstNode | undefined => {
  let child = node;
  for (const parent of ancestors(node)) {
    if (FUNCTION_TYPES.has(parent.type)) return parent;
    if (parent.type === "TryStatement" && parent.block === child && parent.handler) return undefined;
    child = parent;
  }
  return undefined;
};

export const noThrowInEffect: Rule = problem(
  "Disallow a throw that escapes an Effect generator or an inline Effect.try/tryPromise error mapper.",
  {
    createOnce(context) {
      return {
        ThrowStatement(node) {
          const callback = uncaughtCallback(node);
          if (!callback) return;
          const kind = callbackKind(context, callback);
          if (!kind) return;

          context.report({
            node,
            message:
              kind === "generator"
                ? "Use a typed Effect.fail for expected failures or Effect.die for intentional defects."
                : "Return the mapped error from catch. Throwing from catch turns the failure into a defect.",
          });
        },
      };
    },
  }
);
