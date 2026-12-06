import { gate, problem } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";
import { isDrizzleCoreSource, isLooseTypeNode, resolveImport } from "./shared.js";

const memberKeyName = (key: AstNode): string => {
  if (key.type === "Identifier") return key.name;
  return key.type === "Literal" ? String(key.value) : "";
};

const findDataTypeMember = (literal: Extract<AstNode, { type: "TSTypeLiteral" }>): AstNode | null => {
  for (const member of literal.members) {
    if (member.type !== "TSPropertySignature") continue;
    if (memberKeyName(member.key) === "data") return member.typeAnnotation?.typeAnnotation ?? null;
  }
  return null;
};

export const requireTypedCustomType: Rule = problem(
  "Require an explicit, concrete `data` type argument on Drizzle `customType<{ data: T }>({...})` definitions.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "customType");
        },
        CallExpression(node) {
          const origin = resolveImport(context, node.callee);
          if (!origin || !isDrizzleCoreSource(origin.source) || origin.imported !== "customType") return;

          const typeArg = node.typeArguments?.params[0];
          if (!typeArg) {
            context.report({
              node,
              message:
                "Provide an explicit type argument `customType<{ data: MyType; driverData: ... }>({...})` so this custom column is not inferred as `unknown`.",
            });
            return;
          }

          if (typeArg.type === "TSTypeLiteral") {
            const dataType = findDataTypeMember(typeArg);
            if (!dataType || isLooseTypeNode(dataType)) {
              context.report({
                node: dataType ?? typeArg,
                message:
                  "Specify a concrete `data` type in `customType<{ data: MyType }>({...})` instead of omitting it or using a loose type (`unknown` / `any`).",
              });
            }
            return;
          }

          if (isLooseTypeNode(typeArg)) {
            context.report({
              node: typeArg,
              message:
                "Provide a concrete type argument `customType<{ data: MyType }>({...})` instead of a loose type.",
            });
          }
        },
      };
    },
  }
);
