import { problem, propertyValue } from "../../../lib/ast.js";
import type { RuleFix, RuleFixer } from "../../../lib/fix.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { globalPath, type InlineFunction, promiseThunk } from "./shared.js";

const directReturn = (body: AstNode): AstNode | null | undefined => {
  if (body.type !== "BlockStatement") return body;
  const [statement] = body.body;
  return body.body.length === 1 && statement?.type === "ReturnStatement" ? statement.argument : undefined;
};

const couldSupplySignal = (node: AstNode | undefined): boolean => {
  if (!node) return false;
  if (node.type !== "ObjectExpression") return true;
  return (
    node.properties.some(property => property.type !== "Property" || property.computed) ||
    propertyValue(node, "signal") !== null
  );
};

const signalParamPlan = (
  context: RuleContext,
  thunk: InlineFunction
): { name: string; paramEdit?: (fixer: RuleFixer) => RuleFix } | null => {
  if (thunk.params.length > 0) {
    const [first] = thunk.params;
    return first?.type === "Identifier" ? { name: first.name } : null;
  }
  const scope = context.sourceCode.getScope(thunk);
  if (scope.set.has("signal") || scope.through.some(ref => ref.identifier.name === "signal")) return null;
  const text = context.sourceCode.text;
  const idEnd = thunk.type === "FunctionExpression" && thunk.id ? thunk.id.end : thunk.start;
  const searchStart = thunk.typeParameters?.end ?? idEnd;
  if (!thunk.body) return null;
  const openParen = text.indexOf("(", searchStart);
  const closeParen = openParen === -1 ? -1 : text.indexOf(")", openParen + 1);
  if (closeParen === -1 || closeParen >= thunk.body.start) return null;
  if (text.slice(openParen + 1, closeParen).trim() !== "") return null;
  return { name: "signal", paramEdit: fixer => fixer.replaceTextRange([openParen + 1, closeParen], "signal") };
};

const fetchArgEdit = (
  context: RuleContext,
  fetch: Extract<AstNode, { type: "CallExpression" }>,
  signalName: string
): ((fixer: RuleFixer) => RuleFix) | null => {
  if (fetch.arguments.length > 2) return null;
  const propText = signalName === "signal" ? "signal" : `signal: ${signalName}`;
  const [url, options] = fetch.arguments;
  if (!url) return null;
  if (!options) {
    const afterUrl = context.sourceCode.text.slice(url.end, fetch.end);
    const comma = afterUrl.trimStart().startsWith(",") ? "" : ",";
    return fixer => fixer.insertTextAfter(url, `${comma} { ${propText} }`);
  }
  if (options.type !== "ObjectExpression") return null;
  if (options.properties.length === 0) {
    if (context.sourceCode.getCommentsInside(options).length > 0) return null;
    return fixer => fixer.replaceText(options, `{ ${propText} }`);
  }
  const last = options.properties.at(-1);
  if (!last) return null;
  const afterLast = context.sourceCode.text.slice(last.end, options.end);
  const comma = afterLast.trimStart().startsWith(",") ? "" : ",";
  return fixer => fixer.insertTextAfter(last, `${comma} ${propText}`);
};

export const forwardFetchSignal: Rule = problem(
  "Forward an AbortSignal to a direct fetch of a literal URL inside Effect.promise or Effect.tryPromise.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        CallExpression(node) {
          const thunk = promiseThunk(context, node);
          if (!thunk?.body) return;

          const result = directReturn(thunk.body);
          const fetch = result?.type === "AwaitExpression" ? result.argument : result;
          if (fetch?.type !== "CallExpression" || globalPath(context, fetch.callee) !== "fetch") return;

          const [url, options] = fetch.arguments;
          const literalUrl =
            url?.type === "TemplateLiteral" || (url?.type === "Literal" && typeof url.value === "string");
          if (!literalUrl || couldSupplySignal(options)) return;

          const paramPlan = signalParamPlan(context, thunk);
          const argEdit = paramPlan ? fetchArgEdit(context, fetch, paramPlan.name) : null;
          context.report({
            node: fetch,
            message:
              "Accept the Effect AbortSignal as a parameter and pass it in fetch options so interruption can cancel the request.",
            ...(paramPlan && argEdit
              ? {
                  fix: fixer => (paramPlan.paramEdit ? [paramPlan.paramEdit(fixer), argEdit(fixer)] : argEdit(fixer)),
                }
              : {}),
          });
        },
      };
    },
  }
);
