import {
  bindingOf,
  constInit,
  gate,
  importedSpecifiers,
  isFunction,
  isFunctionNode,
  problem,
  propertyKeyName,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";

const QUERY_PACKAGE = "@tanstack/react-query";

/** Each role a feature's query code plays, with the file that holds it. */
const ROLES = {
  requests: { holds: "request functions", file: "<feature>.requests.ts" },
  keys: { holds: "a key factory", file: "<feature>.keys.ts" },
  queries: { holds: "query hooks", file: "<feature>.queries.ts" },
  mutations: { holds: "mutation hooks", file: "<feature>.mutations.ts" },
} as const;

type Role = keyof typeof ROLES;

const ROLE_ORDER: readonly Role[] = ["requests", "keys", "queries", "mutations"];

const ROLE_OF_CALL = new Map<string, Role>([
  ["queryOptions", "keys"],
  ["infiniteQueryOptions", "keys"],
  ["useQuery", "queries"],
  ["useInfiniteQuery", "queries"],
  ["useSuspenseQuery", "queries"],
  ["useSuspenseInfiniteQuery", "queries"],
  ["useQueries", "queries"],
  ["useSuspenseQueries", "queries"],
  ["useMutation", "mutations"],
]);

const REQUEST_KEYS = new Set(["queryFn", "mutationFn"]);

/** The expression a function hands back: its arrow body, or the argument of its last top-level `return`. */
const returned = (fn: AstNode): AstNode | undefined => {
  if (!isFunctionNode(fn)) return undefined;
  if (fn.body.type !== "BlockStatement") return unwrapExpr(fn.body);
  let result: AstNode | undefined;
  for (const statement of fn.body.body) {
    if (statement.type === "ReturnStatement") result = unwrapExpr(statement.argument);
  }
  return result;
};

/** The name a call chain starts from: `load(id).catch(report)` starts at `load`. */
const chainStart = (expression: AstNode | undefined): AstNode | undefined => {
  let current = expression;
  while (current) {
    if (current.type === "AwaitExpression") current = unwrapExpr(current.argument);
    else if (current.type === "CallExpression") current = unwrapExpr(current.callee);
    else if (current.type === "MemberExpression") current = unwrapExpr(current.object);
    else return current;
  }
  return undefined;
};

/** Whether a `queryFn` or `mutationFn` hands its work to a function this file declares at module scope. */
const runsLocalRequest = (context: RuleContext, value: AstNode): boolean => {
  const start = isFunction(value) ? chainStart(returned(value)) : unwrapExpr(value);
  if (start?.type !== "Identifier") return false;
  const binding = bindingOf(context, start);
  if (binding === undefined || binding.scope.type !== "module") return false;
  return binding.defs.some(def => def.type === "FunctionName") || isFunction(unwrapExpr(constInit(binding)));
};

const messageFor = (roles: Role[]): string => {
  const held = roles.map(role => ROLES[role].holds);
  const files = roles.map(role => `\`${ROLES[role].file}\``);
  return `This file holds ${held.slice(0, -1).join(", ")} and ${held.at(-1)}. Give each its own file: ${files.join(", ")}.`;
};

export const oneRolePerFile: Rule = problem(
  "Require a file to hold only one of a feature's request functions, key factory, query hooks and mutation hooks. Mixed together, a change to one pulls in the others, and callers reach past the key factory because it is not a module of its own.",
  {
    createOnce(context: RuleContext) {
      const calls = new Map<string, Role>();
      const namespaces = new Set<string>();
      const found = new Map<Role, AstNode>();

      const note = (role: Role, node: AstNode): void => {
        if (!found.has(role)) found.set(role, node);
      };

      const roleOf = (callee: AstNode): Role | undefined => {
        if (callee.type === "Identifier") return calls.get(callee.name);
        if (callee.type !== "MemberExpression" || callee.computed) return undefined;
        const { object, property } = callee;
        if (object.type !== "Identifier" || !namespaces.has(object.name)) return undefined;
        return property.type === "Identifier" ? ROLE_OF_CALL.get(property.name) : undefined;
      };

      return {
        before() {
          calls.clear();
          namespaces.clear();
          found.clear();
          return gate(context, QUERY_PACKAGE);
        },
        ImportDeclaration(node) {
          for (const specifier of importedSpecifiers(node, QUERY_PACKAGE)) {
            if (specifier.type === "ImportNamespaceSpecifier") namespaces.add(specifier.local.name);
            if (specifier.type !== "ImportSpecifier" || specifier.imported.type !== "Identifier") continue;
            const role = ROLE_OF_CALL.get(specifier.imported.name);
            if (role !== undefined) calls.set(specifier.local.name, role);
          }
        },
        CallExpression(node) {
          const role = roleOf(node.callee);
          if (role !== undefined) note(role, node.callee);
        },
        Property(node) {
          if (found.has("requests") || !REQUEST_KEYS.has(propertyKeyName(node))) return;
          if (runsLocalRequest(context, node.value)) note("requests", node.value);
        },
        "Program:exit"() {
          const roles = ROLE_ORDER.filter(role => found.has(role));
          if (roles.length < 2) return;
          const [, second] = found.values();
          if (second) context.report({ node: second, message: messageFor(roles) });
        },
      };
    },
  }
);
