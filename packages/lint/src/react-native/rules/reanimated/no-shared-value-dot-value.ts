import { bindingOf, isFunctionNode } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext, Variable } from "../../../lib/types.js";
import { isProducerCall } from "./shared.js";

const MESSAGES = {
  read: "Read this shared value with `.get()` so the React Compiler can track the read.",
  write: "Write this shared value with `.set(...)` so the React Compiler can track the mutation.",
  compound:
    "Write this shared value with `.set(v => ...)`, or `.set(x.get() ...)`, so the React Compiler can track the mutation.",
};

const COMPOUND_OPERATORS = new Map([
  ["+=", "+"],
  ["-=", "-"],
  ["*=", "*"],
  ["/=", "/"],
]);

/** The identifier a plain `x.value` reads from, or null when the node is not one. */
const dotValueOwner = (node: AstNode | null | undefined): Extract<AstNode, { type: "Identifier" }> | null => {
  if (node?.type !== "MemberExpression" || node.optional || node.computed) return null;
  const { object, property } = node;
  if (object.type !== "Identifier") return null;
  if (property.type !== "Identifier" || property.name !== "value") return null;
  return object;
};

/** A parent that makes `x.value` a write target no `.get()` rewrite can stand in for. */
const WRITE_TARGET_PARENTS = new Set([
  "UpdateExpression",
  "ArrayPattern",
  "ObjectPattern",
  "RestElement",
  "AssignmentPattern",
]);

const isWriteTargetRead = (node: AstNode): boolean => {
  const { parent } = node;
  if (!parent) return false;
  if (parent.type === "AssignmentExpression" && parent.left === node) return true;
  if (WRITE_TARGET_PARENTS.has(parent.type)) return true;
  if (parent.type === "UnaryExpression" && parent.operator === "delete") return true;
  if ((parent.type === "ForInStatement" || parent.type === "ForOfStatement") && parent.left === node) return true;
  return parent.type === "Property" && parent.value === node && parent.parent.type === "ObjectPattern";
};

type Candidate =
  | { kind: "read"; node: AstNode; owner: Extract<AstNode, { type: "Identifier" }> }
  | { kind: "update"; node: AstNode; owner: Extract<AstNode, { type: "Identifier" }> }
  | { kind: "write"; node: AstNode; owner: Extract<AstNode, { type: "Identifier" }>; right: AstNode }
  | {
      kind: "compound";
      node: AstNode;
      owner: Extract<AstNode, { type: "Identifier" }>;
      operator: string;
      right: AstNode;
    };

const reportCandidate = (context: RuleContext, candidate: Candidate): void => {
  const { node, owner } = candidate;
  const name = owner.name;
  if (candidate.kind === "update") {
    context.report({ node, message: MESSAGES.compound });
    return;
  }
  if (candidate.kind === "read") {
    const isNewCallee = node.parent?.type === "NewExpression" && node.parent.callee === node;
    const replacement = isNewCallee ? `(${name}.get())` : `${name}.get()`;
    context.report({
      node,
      message: MESSAGES.read,
      fix: fixer => fixer.replaceText(node, replacement),
    });
    return;
  }

  const rawRight = context.sourceCode.getText(candidate.right);
  const rightArg = candidate.right.type === "SequenceExpression" ? `(${rawRight})` : rawRight;
  const replacement =
    candidate.kind === "compound"
      ? `${name}.set(${name}.get() ${candidate.operator} (${rawRight}))`
      : `${name}.set(${rightArg})`;
  const message = candidate.kind === "compound" ? MESSAGES.compound : MESSAGES.write;
  const safeFix =
    node.parent?.type === "ExpressionStatement" && (candidate.kind === "compound" || !isFunctionNode(candidate.right));

  if (safeFix) {
    context.report({ node, message, fix: fixer => fixer.replaceText(node, replacement) });
    return;
  }
  context.report({
    node,
    message,
    suggest: [{ desc: `Rewrite as ${name}.set(...)`, fix: fixer => fixer.replaceText(node, replacement) }],
  });
};

export const noSharedValueDotValue: Rule = {
  meta: {
    type: "problem",
    fixable: "code",
    hasSuggestions: true,
    docs: {
      description:
        "Shared values are read with `.get()` and written with `.set(...)`, never through `.value`. React Compiler cannot track a `.value` access.",
    },
  },
  createOnce(context: RuleContext) {
    const vars = new Set<Variable>();
    const candidates: Candidate[] = [];
    return {
      before() {
        vars.clear();
        candidates.length = 0;
      },
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier" || !isProducerCall(node.init)) return;
        const variable = bindingOf(context, node.id);
        if (variable) vars.add(variable);
      },
      AssignmentExpression(node) {
        const owner = dotValueOwner(node.left);
        if (!owner) return;
        const operator = COMPOUND_OPERATORS.get(node.operator);
        if (operator) {
          candidates.push({ kind: "compound", node, owner, operator, right: node.right });
          return;
        }
        if (node.operator !== "=") return;
        candidates.push({ kind: "write", node, owner, right: node.right });
      },
      UpdateExpression(node) {
        const owner = dotValueOwner(node.argument);
        if (owner) candidates.push({ kind: "update", node, owner });
      },
      MemberExpression(node) {
        const owner = dotValueOwner(node);
        if (!owner || isWriteTargetRead(node)) return;
        candidates.push({ kind: "read", node, owner });
      },
      "Program:exit"() {
        for (const candidate of candidates) {
          const variable = bindingOf(context, candidate.owner);
          if (!variable || !vars.has(variable)) continue;
          reportCandidate(context, candidate);
        }
      },
    };
  },
};
