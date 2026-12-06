import { basename } from "node:path";

import {
  gate,
  importBinding,
  memberProp,
  optionsOf,
  problem,
  propertyKeyName,
  subtreeHas,
  unwrapExpr,
} from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";

interface OneComponentOptions {
  primitivesDir?: string;
}

const PASCAL_RE = /^[A-Z][A-Za-z0-9]*$/;
const SCREAMING_RE = /^[A-Z0-9_]+$/;
const FN_EXPR_TYPES = new Set(["ArrowFunctionExpression", "FunctionExpression"]);
const COMPONENT_WRAPPERS = new Set(["memo", "forwardRef"]);

const isComponentName = (name: string): boolean => PASCAL_RE.test(name) && !SCREAMING_RE.test(name);

const calleeName = (raw: AstNode): string => {
  const node = unwrapExpr(raw);
  if (node?.type === "Identifier") return node.name;
  return node?.type === "MemberExpression" ? memberProp(node) : "";
};

const isComponentInit = (raw: AstNode | null | undefined): boolean => {
  const node = unwrapExpr(raw);
  if (!node) return false;
  if (FN_EXPR_TYPES.has(node.type)) return true;
  if (node.type === "CallExpression" && COMPONENT_WRAPPERS.has(calleeName(node.callee))) {
    return isComponentInit(node.arguments[0]);
  }
  return false;
};

const containsJsx = (node: AstNode): boolean =>
  subtreeHas(node, child => child.type === "JSXElement" || child.type === "JSXFragment");

const hasRootPrefix = (name: string, root: string): boolean =>
  name.startsWith(root) && /^(?:[A-Z]|$)/.test(name.slice(root.length));

const pascalFromKebab = (base: string): string =>
  base
    .replace(/\.tsx$/, "")
    .split("-")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

const addDeclNames = (decl: AstNode | null | undefined, names: Set<string>): void => {
  if (!decl) return;
  if (decl.type === "VariableDeclaration") {
    for (const d of decl.declarations) if (d.id.type === "Identifier") names.add(d.id.name);
  } else if (decl.type === "Identifier") {
    names.add(decl.name);
  } else if ("id" in decl && decl.id?.type === "Identifier") {
    names.add(decl.id.name);
  }
};

const collectExportedNames = (program: Extract<AstNode, { type: "Program" }>): Set<string> => {
  const names = new Set<string>();
  for (const stmt of program.body) {
    if (stmt.type === "ExportDefaultDeclaration") {
      addDeclNames(stmt.declaration, names);
      continue;
    }
    if (stmt.type !== "ExportNamedDeclaration" || stmt.source) continue;
    for (const spec of stmt.specifiers) {
      if (spec.local.type === "Identifier") names.add(spec.local.name);
    }
    addDeclNames(stmt.declaration, names);
  }
  return names;
};

const topLevelDecls = (program: Extract<AstNode, { type: "Program" }>): AstNode[] => {
  const out: AstNode[] = [];
  for (const stmt of program.body) {
    if (stmt.type === "ExportNamedDeclaration" || stmt.type === "ExportDefaultDeclaration") {
      if (stmt.declaration) out.push(stmt.declaration);
    } else {
      out.push(stmt);
    }
  }
  return out;
};

const variableCandidates = (decl: Extract<AstNode, { type: "VariableDeclaration" }>) => {
  const out: { id: Extract<AstNode, { type: "Identifier" }>; owner: AstNode }[] = [];
  for (const d of decl.declarations) {
    if (d.id.type === "Identifier" && isComponentName(d.id.name) && isComponentInit(d.init)) {
      out.push({ id: d.id, owner: d });
    }
  }
  return out;
};

const collectCandidates = (decls: AstNode[]) => {
  const out: { id: Extract<AstNode, { type: "Identifier" }>; owner: AstNode }[] = [];
  for (const decl of decls) {
    if (
      (decl.type === "FunctionDeclaration" || decl.type === "ClassDeclaration") &&
      decl.id &&
      isComponentName(decl.id.name)
    ) {
      out.push({ id: decl.id, owner: decl });
    } else if (decl.type === "VariableDeclaration") {
      out.push(...variableCandidates(decl));
    }
  }
  return out;
};

const objectIdValues = (obj: AstNode | undefined): string[] => {
  if (obj?.type !== "ObjectExpression") return [];
  const out: string[] = [];
  for (const prop of obj.properties) {
    if (prop.type !== "Property" || propertyKeyName(prop) === "") continue;
    const val = unwrapExpr(prop.value);
    if (val?.type === "Identifier") out.push(val.name);
  }
  return out;
};

const isObjectAssign = (node: AstNode | undefined): node is Extract<AstNode, { type: "CallExpression" }> => {
  if (node?.type !== "CallExpression") return false;
  const callee = unwrapExpr(node.callee);
  if (callee?.type !== "MemberExpression" || memberProp(callee) !== "assign") return false;
  const obj = unwrapExpr(callee.object);
  return obj?.type === "Identifier" && obj.name === "Object";
};

const namespaceMembers = (raw: AstNode | null | undefined): string[] | null => {
  const init = unwrapExpr(raw);
  if (init?.type === "ObjectExpression") return objectIdValues(init);
  if (!isObjectAssign(init)) return null;
  const [target, ...sources] = init.arguments.map(arg => unwrapExpr(arg));
  const members = sources.flatMap(source => objectIdValues(source));
  return target?.type === "Identifier" ? [target.name, ...members] : members;
};

const matchesVarNamespace = (
  decl: Extract<AstNode, { type: "VariableDeclaration" }>,
  names: string[],
  exported: Set<string>
): boolean =>
  decl.declarations.some(d => {
    if (d.id.type !== "Identifier" || !isComponentName(d.id.name) || !exported.has(d.id.name)) return false;
    const members = namespaceMembers(d.init);
    return !!members && names.every(n => members.includes(n));
  });

const coversAll = (members: string[] | null, names: string[]): boolean =>
  !!members && names.every(n => members.includes(n));

const isNamespaceCompound = (decls: AstNode[], names: string[], exported: Set<string>): boolean => {
  for (const decl of decls) {
    if (decl.type === "VariableDeclaration" && matchesVarNamespace(decl, names, exported)) return true;
    if (
      (decl.type === "ObjectExpression" || decl.type === "CallExpression") &&
      coversAll(namespaceMembers(decl), names)
    ) {
      return true;
    }
    if (decl.type !== "ExpressionStatement") continue;
    const members = namespaceMembers(decl.expression);
    if (members?.[0] && exported.has(members[0]) && coversAll(members, names)) return true;
  }
  return false;
};

const declaresReactContext = (program: Extract<AstNode, { type: "Program" }>, decls: AstNode[]): boolean => {
  const ctx = importBinding("react", "createContext");
  for (const stmt of program.body) ctx.add(stmt);
  return decls.some(
    decl => decl.type === "VariableDeclaration" && decl.declarations.some(d => ctx.isCall(unwrapExpr(d.init)))
  );
};

const sharesContextRoot = (names: string[]): boolean => {
  const roots = names.flatMap(name =>
    name.endsWith("Provider") && name.length > "Provider".length ? [name, name.slice(0, -"Provider".length)] : [name]
  );
  return roots.some(root => isComponentName(root) && names.every(name => hasRootPrefix(name, root)));
};

export const oneComponentPerFile: Rule = problem(
  "Keep one React component per `.tsx` file, except compound components (shared React context families, exported namespace objects, or files inside `primitivesDir`).",
  {
    meta: {
      schema: [
        {
          type: "object",
          properties: {
            primitivesDir: {
              type: "string",
              default: "",
              description:
                "Path fragment for UI primitive files whose exported components share the filename's PascalCase prefix (for example `components/ui`).",
            },
          },
          additionalProperties: false,
        },
      ],
    },
    createOnce(context) {
      return {
        before() {
          return context.filename.endsWith(".tsx") && gate(context, "<");
        },
        Program(program) {
          const decls = topLevelDecls(program);
          const candidates = collectCandidates(decls);
          if (candidates.length <= 1) return;
          const exported = collectExportedNames(program);
          const components = candidates
            .filter(def => containsJsx(def.owner))
            .map(def => ({ name: def.id.name, node: def.id, exported: exported.has(def.id.name) }));
          if (components.length <= 1) return;

          const names = components.map(c => c.name);
          const allExported = components.every(c => c.exported);
          const { primitivesDir } = optionsOf<OneComponentOptions>(context, {});
          const normalized = `/${context.filename.replaceAll("\\", "/")}`;
          if (primitivesDir && normalized.includes(`/${primitivesDir.replace(/^\/|\/$/g, "")}/`)) {
            const root = pascalFromKebab(basename(context.filename));
            if (allExported && names.every(name => hasRootPrefix(name, root))) return;
          }
          if (isNamespaceCompound(decls, names, exported)) return;
          if (allExported && declaresReactContext(program, decls) && sharesContextRoot(names)) return;

          const [first, ...rest] = components;
          for (const component of rest) {
            context.report({
              node: component.node,
              message: `Keep one React component per file (found \`${component.name}\` alongside \`${first?.name ?? ""}\`). Split into separate files, or group true compound components with a shared React context or exported namespace.`,
            });
          }
        },
      };
    },
  }
);
