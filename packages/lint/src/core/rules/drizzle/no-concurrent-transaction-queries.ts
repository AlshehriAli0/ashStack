import {
  bindingOf,
  constInit,
  findInSubtree,
  gate,
  isShadowed,
  memberProp,
  optionsOf,
  problem,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext, Variable } from "../../../lib/types.js";
import { isTransactionParam, isTransactionType } from "./shared.js";

interface ConcurrentTxOptions {
  wrappers?: string[];
}

const PROMISE_COMBINATORS = new Set(["all", "allSettled", "race", "any"]);

const isDirectTxVar = (
  context: RuleContext,
  variable: Variable | undefined,
  wrappers: ReadonlySet<string>,
  visiting?: Set<Variable>
): boolean => {
  if (!variable || variable.defs.length !== 1 || visiting?.has(variable)) return false;
  const [def] = variable.defs;
  if (!def) return false;
  if (isTransactionType(def.name.typeAnnotation) || isTransactionParam(def, wrappers)) return true;
  const init = unwrapExpr(constInit(variable));
  if (init?.type !== "Identifier") return false;
  const seen = visiting ?? new Set<Variable>();
  seen.add(variable);
  const result = isDirectTxVar(context, bindingOf(context, init), wrappers, seen);
  seen.delete(variable);
  return result;
};

const isRefIdentifier = (node: AstNode): node is Extract<AstNode, { type: "Identifier" }> => {
  if (node.type !== "Identifier") return false;
  const { parent } = node;
  if (parent.type === "MemberExpression" && parent.property === node && !parent.computed) return false;
  if (parent.type === "Property" && parent.key === node && !parent.computed && !parent.shorthand) return false;
  return true;
};

const isDeclaredInside = (variable: Variable, range: [number, number]): boolean => {
  const defRange = variable.defs[0]?.node.range;
  return !!defRange && defRange[0] >= range[0] && defRange[1] <= range[1];
};

const findOuterTxVar = (
  context: RuleContext,
  root: AstNode,
  argRange: [number, number],
  wrappers: ReadonlySet<string>
): { variable: Variable; name: string } | null => {
  let found: { variable: Variable; name: string } | null = null;
  findInSubtree(root, node => {
    if (!isRefIdentifier(node)) return false;
    const variable = bindingOf(context, node);
    if (!variable || variable.defs[0]?.name === node) return false;
    if (isDeclaredInside(variable, argRange)) return false;
    if (!isDirectTxVar(context, variable, wrappers)) return false;
    found = { variable, name: node.name };
    return true;
  });
  return found;
};

const resolveArrayElements = (context: RuleContext, raw: AstNode | undefined): (AstNode | null)[] | null => {
  const node = unwrapExpr(raw);
  if (node?.type === "ArrayExpression") return node.elements;
  if (node?.type !== "Identifier") return null;
  const init = unwrapExpr(constInit(bindingOf(context, node)));
  return init?.type === "ArrayExpression" ? init.elements : null;
};

const findConcurrentTx = (context: RuleContext, rawArg: AstNode | undefined, wrappers: ReadonlySet<string>): string => {
  if (!rawArg) return "";
  const elements = resolveArrayElements(context, rawArg);
  if (!elements) return findOuterTxVar(context, rawArg, rawArg.range, wrappers)?.name ?? "";

  const counts = new Map<Variable, number>();
  for (const item of elements) {
    if (!item) continue;
    const hit = findOuterTxVar(context, item, rawArg.range, wrappers);
    if (!hit) continue;
    if (item.type === "SpreadElement") return hit.name;
    const next = (counts.get(hit.variable) ?? 0) + 1;
    if (next >= 2) return hit.name;
    counts.set(hit.variable, next);
  }
  return "";
};

export const noConcurrentTransactionQueries: Rule = problem(
  "Disallow running concurrent queries on a single Drizzle transaction handle inside Promise.all/allSettled/race/any.",
  {
    meta: {
      schema: [
        {
          type: "object",
          properties: {
            wrappers: {
              type: "array",
              items: { type: "string" },
              default: [],
              description:
                "Additional transaction wrapper function names whose callback receives a Drizzle transaction as its first parameter.",
            },
          },
          additionalProperties: false,
        },
      ],
    },
    createOnce(context) {
      let wrappers: Set<string> = new Set();
      return {
        before() {
          if (!gate(context, "Promise")) return false;
          wrappers = new Set(optionsOf<ConcurrentTxOptions>(context, {}).wrappers ?? []);
          return true;
        },
        CallExpression(node) {
          if (node.arguments.length === 0) return;
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression") return;
          const method = memberProp(callee);
          if (!PROMISE_COMBINATORS.has(method)) return;
          const host = unwrapExpr(callee.object);
          if (host?.type !== "Identifier" || host.name !== "Promise" || isShadowed(context, host)) return;

          const txName = findConcurrentTx(context, node.arguments[0], wrappers);
          if (txName === "") return;
          context.report({
            node,
            message: `Do not run concurrent queries on Drizzle transaction \`${txName}\` inside \`Promise.${method}()\`. Serialize transaction queries sequentially or batch them into one SQL statement.`,
          });
        },
      };
    },
  }
);
