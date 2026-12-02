import { problem, propertyValue } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";
import { globalPath, promiseThunk } from "./shared.js";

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

export const forwardFetchSignal: Rule = problem(
  "Forward an AbortSignal to a direct fetch of a literal URL inside Effect.promise or Effect.tryPromise.",
  {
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
          context.report({
            node: fetch,
            message:
              "Accept the Effect AbortSignal as a parameter and pass it in fetch options so interruption can cancel the request.",
          });
        },
      };
    },
  }
);
