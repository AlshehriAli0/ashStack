import { gate, isFunctionNode, memberProp, problem, propertyKeyName, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";
import { isDrizzleSql, isLooseTypeNode, isQueryFindCall, walkFluentChain } from "./shared.js";

const PROJECTION_METHODS_ARG0 = new Set(["select", "selectDistinct", "returning"]);
const RETURN_WRAPPERS = new Set(["ParenthesizedExpression", "ReturnStatement", "BlockStatement"]);

const unwrapProjectionContainer = (start: AstNode): { current: AstNode; parent: AstNode | null } => {
  let current: AstNode = start;
  let parent: AstNode | null = current.parent;
  while (parent && RETURN_WRAPPERS.has(parent.type)) {
    if (parent.type !== "BlockStatement") current = parent;
    parent = parent.parent;
  }
  if (parent && isFunctionNode(parent)) {
    current = parent;
    parent = parent.parent;
  }
  return { current, parent };
};

const isProjectionOwner = (obj: AstNode, owner: AstNode | null): boolean => {
  if (owner?.type === "CallExpression") {
    const callee = unwrapExpr(owner.callee);
    if (callee?.type !== "MemberExpression") return false;
    const method = memberProp(callee);
    if (PROJECTION_METHODS_ARG0.has(method) && owner.arguments[0] === obj) return true;
    return method === "selectDistinctOn" && owner.arguments[1] === obj;
  }
  if (owner?.type !== "Property" || propertyKeyName(owner) !== "extras") return false;
  const findOpts = owner.parent;
  const findCall = findOpts.type === "ObjectExpression" ? findOpts.parent : null;
  return findCall?.type === "CallExpression" && isQueryFindCall(unwrapExpr(findCall.callee));
};

const isProjectedSql = (node: AstNode): boolean => {
  let chainTip: AstNode = node;
  for (const step of walkFluentChain(node)) {
    if (step.method === "mapWith") return false;
    chainTip = step.call;
  }

  let { current, parent } = unwrapProjectionContainer(chainTip);
  let obj: AstNode | null = null;
  while (parent?.type === "Property" && parent.value === current && parent.parent.type === "ObjectExpression") {
    if (obj && propertyKeyName(parent) === "extras") break;
    obj = parent.parent;
    current = obj;
    parent = obj.parent;
  }
  return !!obj && isProjectionOwner(obj, parent);
};

export const requireTypedSql: Rule = problem(
  "Require concrete type arguments (`sql<T>`) or `.mapWith(...)` on projected `sql` template expressions in `.select()`, `.returning()`, and relational `extras`.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "drizzle-orm", "sql`", "sql<");
        },
        TaggedTemplateExpression(node) {
          if (!isDrizzleSql(context, node.tag) || !isProjectedSql(node)) return;
          const typeArg = node.typeArguments?.params[0];
          if (!typeArg) {
            context.report({
              node,
              message:
                "Provide an explicit type argument (`sql<T>` or `.mapWith(...)`) on projected `sql` expressions so the selected field is not inferred as `unknown`.",
            });
            return;
          }
          if (isLooseTypeNode(typeArg)) {
            context.report({
              node: typeArg,
              message:
                "Use a concrete type argument on projected `sql<T>` expressions instead of a loose type (`unknown`, `any`, `object`, or `Record<string, unknown>`).",
            });
          }
        },
      };
    },
  }
);
