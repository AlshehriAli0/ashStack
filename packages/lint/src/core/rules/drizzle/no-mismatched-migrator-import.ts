import { gate, problem } from "../../../lib/ast.js";
import type { AstNode, Rule } from "../../../lib/types.js";

const MIGRATOR_RE = /^drizzle-orm\/([^/]+)\/migrator$/;
const DRIVER_RE = /^drizzle-orm\/([^/]+)$/;

const NON_DRIVER_SUBPATHS = new Set([
  "pg-core",
  "mysql-core",
  "sqlite-core",
  "singlestore-core",
  "mssql-core",
  "relations",
  "_relations",
  "sql",
  "zod",
  "valibot",
  "typebox",
  "typebox-legacy",
  "arktype",
  "column",
  "column-builder",
  "entity",
  "errors",
  "logger",
  "migrator",
  "operations",
  "pg-proxy",
  "subquery",
  "table",
  "utils",
  "view",
  "view-common",
  "version",
]);

export const noMismatchedMigratorImport: Rule = problem(
  "Disallow importing a Drizzle migrator (`drizzle-orm/<driver>/migrator`) for a different driver than the `drizzle-orm/<driver>` imported in the same file.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      let drivers = new Set<string>();
      let migrators: { driver: string; node: Extract<AstNode, { type: "ImportDeclaration" }> }[] = [];
      return {
        before() {
          if (!gate(context, "/migrator")) return false;
          drivers = new Set();
          migrators = [];
          return true;
        },
        ImportDeclaration(node) {
          const source = node.source.value;
          const mig = MIGRATOR_RE.exec(source);
          if (mig?.[1]) {
            migrators.push({ driver: mig[1], node });
            return;
          }
          const drv = DRIVER_RE.exec(source);
          if (drv?.[1] && !NON_DRIVER_SUBPATHS.has(drv[1])) drivers.add(drv[1]);
        },
        "Program:exit"() {
          if (drivers.size === 0 || migrators.length === 0) return;
          const singleDriver = drivers.size === 1 ? [...drivers][0] : undefined;
          for (const { driver, node } of migrators) {
            if (drivers.has(driver)) continue;
            const imported = [...drivers].join("`, `");
            const rawSource = context.sourceCode.getText(node.source);
            const quote = rawSource.startsWith("'") ? "'" : '"';
            context.report({
              node,
              message: `Migrator import \`drizzle-orm/${driver}/migrator\` does not match the imported Drizzle driver (\`${imported}\`). Import \`migrate\` from the matching driver subpath.`,
              ...(singleDriver
                ? {
                    fix: fixer =>
                      fixer.replaceText(node.source, `${quote}drizzle-orm/${singleDriver}/migrator${quote}`),
                  }
                : {}),
            });
          }
        },
      };
    },
  }
);
