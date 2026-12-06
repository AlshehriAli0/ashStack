import { bindingOf, gate, isFunctionNode, memberProp, problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext, Scope, Variable } from "../../../lib/types.js";

const DB_QUERY_METHODS = new Set([
  "select",
  "selectDistinct",
  "selectDistinctOn",
  "insert",
  "update",
  "delete",
  "execute",
  "transaction",
  "$count",
  "$with",
  "batch",
]);

interface TxScope {
  cb: AstNode;
  dbText: string;
  dbVar: Variable | undefined;
  txName: string;
  txVar: Variable | undefined;
}

const firstParamIdent = (fn: AstNode): Extract<AstNode, { type: "Identifier" }> | null => {
  if (!isFunctionNode(fn)) return null;
  const first = fn.params[0];
  if (first?.type === "Identifier") return first;
  if (first?.type === "AssignmentPattern" && first.left.type === "Identifier") return first.left;
  return null;
};

const isTxInScope = (context: RuleContext, refNode: AstNode, hit: TxScope): boolean => {
  if (!hit.txVar) return false;
  for (let scope: Scope | null = context.sourceCode.getScope(refNode); scope; scope = scope.upper) {
    const found = scope.set.get(hit.txName);
    if (found) return found === hit.txVar;
  }
  return false;
};

const matchesScopeEntry = (context: RuleContext, entry: TxScope, target: AstNode): boolean => {
  if (target.type !== "Identifier") return context.sourceCode.getText(target) === entry.dbText;
  const targetVar = bindingOf(context, target);
  return entry.dbVar ? targetVar === entry.dbVar : !targetVar && target.name === entry.dbText;
};

const matchOuterDb = (context: RuleContext, stack: TxScope[], raw: AstNode): TxScope | null => {
  const target = unwrapExpr(raw);
  if (!target) return null;
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    const entry = stack[i];
    if (entry && matchesScopeEntry(context, entry, target)) return entry;
  }
  return null;
};

const extractRelationalDbReceiver = (calleeObj: AstNode): AstNode | null => {
  const tbl = unwrapExpr(calleeObj);
  if (tbl?.type !== "MemberExpression") return null;
  const qry = unwrapExpr(tbl.object);
  return qry?.type === "MemberExpression" && memberProp(qry) === "query" ? qry.object : null;
};

const reportOuterUsage = (
  context: RuleContext,
  stack: TxScope[],
  callee: Extract<AstNode, { type: "MemberExpression" }>,
  method: string
): void => {
  if (DB_QUERY_METHODS.has(method)) {
    const hit = matchOuterDb(context, stack, callee.object);
    if (!hit) return;
    context.report({
      node: callee.object,
      message: `Use the transaction handle \`${hit.txName}\` instead of outer \`${hit.dbText}\` inside \`.transaction()\`; queries on \`${hit.dbText}\` run outside the transaction and escape rollback.`,
      ...(isTxInScope(context, callee.object, hit)
        ? { fix: fixer => fixer.replaceText(callee.object, hit.txName) }
        : {}),
    });
    return;
  }
  if (method !== "findMany" && method !== "findFirst") return;
  const receiver = extractRelationalDbReceiver(callee.object);
  const hit = receiver ? matchOuterDb(context, stack, receiver) : null;
  if (!receiver || !hit) return;
  context.report({
    node: receiver,
    message: `Use \`${hit.txName}.query\` instead of outer \`${hit.dbText}.query\` inside \`.transaction()\`; queries on \`${hit.dbText}\` run outside the transaction and escape rollback.`,
    ...(isTxInScope(context, receiver, hit) ? { fix: fixer => fixer.replaceText(receiver, hit.txName) } : {}),
  });
};

const queueTxScope = (
  context: RuleContext,
  pending: Map<AstNode, TxScope>,
  node: Extract<AstNode, { type: "CallExpression" }>,
  callee: Extract<AstNode, { type: "MemberExpression" }>
): void => {
  const cb = unwrapExpr(node.arguments[0]);
  const txIdent = cb ? firstParamIdent(cb) : null;
  const receiver = unwrapExpr(callee.object);
  if (!cb || !txIdent || !receiver) return;
  const dbVar = receiver.type === "Identifier" ? bindingOf(context, receiver) : undefined;
  const txVar = bindingOf(context, txIdent);
  pending.set(cb, { cb, dbText: context.sourceCode.getText(receiver), dbVar, txName: txIdent.name, txVar });
};

export const noOuterDbInTransaction: Rule = problem(
  "Disallow using the outer database client inside a `.transaction(tx => ...)` callback; always use the transaction handle `tx`.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      let stack: TxScope[] = [];
      let pending: Map<AstNode, TxScope> = new Map();

      const enterFn = (node: AstNode) => {
        const entry = pending.get(node);
        if (entry) stack.push(entry);
      };

      const exitFn = (node: AstNode) => {
        if (stack.at(-1)?.cb === node) stack.pop();
      };

      return {
        before() {
          if (!gate(context, ".transaction(")) return false;
          stack = [];
          pending = new Map();
          return true;
        },
        CallExpression(node) {
          const callee = unwrapExpr(node.callee);
          if (callee?.type !== "MemberExpression") return;
          const method = memberProp(callee);
          if (stack.length > 0) reportOuterUsage(context, stack, callee, method);
          if (method === "transaction" && node.arguments.length > 0) queueTxScope(context, pending, node, callee);
        },
        ArrowFunctionExpression: enterFn,
        "ArrowFunctionExpression:exit": exitFn,
        FunctionExpression: enterFn,
        "FunctionExpression:exit": exitFn,
      };
    },
  }
);
