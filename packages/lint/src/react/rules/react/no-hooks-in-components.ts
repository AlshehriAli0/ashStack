import { problem, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";

const HOOK_NAME = /^use[A-Z]/;
const FN_EXPR_TYPES = new Set(["ArrowFunctionExpression", "FunctionExpression"]);

const hookIdsOf = (decl: AstNode): Extract<AstNode, { type: "Identifier" }>[] => {
  if (decl.type === "FunctionDeclaration" && decl.id && HOOK_NAME.test(decl.id.name)) return [decl.id];
  if (decl.type !== "VariableDeclaration") return [];
  const out: Extract<AstNode, { type: "Identifier" }>[] = [];
  for (const d of decl.declarations) {
    const init = unwrapExpr(d.init);
    if (d.id.type === "Identifier" && HOOK_NAME.test(d.id.name) && init && FN_EXPR_TYPES.has(init.type)) {
      out.push(d.id);
    }
  }
  return out;
};

export const noHooksInComponents: Rule = problem(
  "Disallow defining custom React hooks (`use*`) inside `.tsx` component files. Move hooks to a dedicated `.ts` hook module.",
  {
    createOnce(context) {
      return {
        before() {
          return context.filename.endsWith(".tsx");
        },
        Program(program) {
          for (const stmt of program.body) {
            const decl =
              stmt.type === "ExportNamedDeclaration" || stmt.type === "ExportDefaultDeclaration"
                ? stmt.declaration
                : stmt;
            if (!decl) continue;
            for (const id of hookIdsOf(decl)) {
              context.report({
                node: id,
                message: `Custom hook \`${id.name}\` must not be defined in a \`.tsx\` component file. Move it to a dedicated \`.ts\` hook module.`,
              });
            }
          }
        },
      };
    },
  }
);
