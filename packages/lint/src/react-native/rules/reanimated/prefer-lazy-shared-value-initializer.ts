import { bindingOf, crossesFunctionBefore, FUNCTION_TYPES, gate, problem, subtreeHas } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";

const EAGER_INITIALIZER = "Wrap this in a lazy initializer: `useSharedValue(() => compute())`.";
const HOOK_CALL_RE = /^use[A-Z]/;

const isReanimatedImport = (context: RuleContext, ident: Extract<AstNode, { type: "Identifier" }>): boolean => {
  const def = bindingOf(context, ident)?.defs[0];
  if (def?.type !== "ImportBinding") return false;
  const decl = def.node.parent;
  return decl?.type === "ImportDeclaration" && decl.source.value === "react-native-reanimated";
};

const hasUnsafeLazyConstruct = (argument: AstNode): boolean =>
  subtreeHas(argument, current => {
    if (current !== argument && crossesFunctionBefore(current, argument, FUNCTION_TYPES)) return false;
    if (current.type === "AwaitExpression" || current.type === "YieldExpression") return true;
    return (
      current.type === "CallExpression" &&
      current.callee.type === "Identifier" &&
      HOOK_CALL_RE.test(current.callee.name)
    );
  });

export const preferLazySharedValueInitializer: Rule = problem(
  "Pass a computed `useSharedValue` initial value as a function. An eager call runs on every render while only the first result is kept.",
  {
    meta: { fixable: "code" },
    createOnce(context: RuleContext) {
      return {
        before() {
          return gate(context, "useSharedValue");
        },
        CallExpression(node) {
          const { callee } = node;
          if (callee.type !== "Identifier" || callee.name !== "useSharedValue") return;
          const argument = node.arguments[0];
          if (!argument) return;
          const eager =
            (argument.type === "CallExpression" && argument.callee.type === "Identifier") ||
            argument.type === "NewExpression";
          if (!eager) return;
          const canFix = isReanimatedImport(context, callee) && !hasUnsafeLazyConstruct(argument);
          context.report({
            node,
            message: EAGER_INITIALIZER,
            ...(canFix ? { fix: fixer => fixer.insertTextBefore(argument, "() => ") } : {}),
          });
        },
      };
    },
  }
);
