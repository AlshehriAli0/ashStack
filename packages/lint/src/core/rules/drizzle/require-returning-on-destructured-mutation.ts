import { gate, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { configuredNames, DEFAULT_OBJECTS, isDrizzleTarget } from "./shared.js";

const MUTATIONS = new Set(["insert", "update", "delete"]);
const RETURNING_METHODS = new Set(["returning", "$returningId"]);

const findUnreturnedMutation = (
  context: RuleContext,
  raw: AstNode | null | undefined,
  names: ReadonlySet<string>
): { method: string; tip: AstNode } | null => {
  let current = unwrapExpr(raw);
  if (current?.type === "AwaitExpression") current = unwrapExpr(current.argument);
  const tip = current;
  while (current?.type === "CallExpression") {
    const callee = unwrapExpr(current.callee);
    if (callee?.type !== "MemberExpression") return null;
    const method = memberProp(callee);
    if (RETURNING_METHODS.has(method)) return null;
    if (MUTATIONS.has(method) && isDrizzleTarget(context, callee.object, names)) return tip ? { method, tip } : null;
    current = unwrapExpr(callee.object);
  }
  return null;
};

export const requireReturningOnDestructuredMutation: Rule = problem(
  "Require `.returning()` (or `.$returningId()`) when array-destructuring a Drizzle `.insert()`, `.update()`, or `.delete()` call.",
  {
    meta: {
      fixable: "code",
      schema: [
        {
          type: "object",
          properties: {
            drizzleObjectName: {
              default: DEFAULT_OBJECTS,
              description: "Database/transaction identifier name(s) to check.",
              anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
            },
          },
          additionalProperties: false,
        },
      ],
    },
    createOnce(context) {
      let names = new Set<string>(DEFAULT_OBJECTS);
      let isMysql = false;
      const reportUnreturned = (expr: AstNode) => {
        const hit = findUnreturnedMutation(context, expr, names);
        if (!hit) return;
        context.report({
          node: expr,
          message: `Chain \`.returning()\` (or \`.$returningId()\`) before array-destructuring a Drizzle \`.${hit.method}()\` call — without it, no rows are returned.`,
          ...(isMysql ? {} : { fix: fixer => fixer.insertTextAfter(hit.tip, ".returning()") }),
        });
      };
      return {
        before() {
          if (!gate(context, ".insert(", ".update(", ".delete(")) return false;
          names = configuredNames(context);
          isMysql = context.sourceCode.text.includes("mysql");
          return true;
        },
        VariableDeclarator(node) {
          if (node.id.type === "ArrayPattern" && node.init) reportUnreturned(node.init);
        },
        AssignmentExpression(node) {
          if (node.left.type === "ArrayPattern") reportUnreturned(node.right);
        },
      };
    },
  }
);
