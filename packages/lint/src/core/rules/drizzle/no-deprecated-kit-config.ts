import { gate, problem, propertyKeyName, propertyValue, staticString, unwrapExpr } from "../../../lib/ast.js";
import { removePropertyFix } from "../../../lib/fix.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { resolveImport } from "./shared.js";

const LEGACY_DRIVER_TO_DIALECT: Record<string, string> = {
  pg: "postgresql",
  mysql2: "mysql",
  "better-sqlite": "sqlite",
  turso: "turso",
  libsql: "turso",
};

const checkConfigProperty = (
  context: RuleContext,
  config: Extract<AstNode, { type: "ObjectExpression" }>,
  prop: Extract<AstNode, { type: "Property" }>,
  hasDialect: boolean
): void => {
  const key = propertyKeyName(prop);
  if (key === "strict") {
    context.report({
      node: prop,
      message:
        "`strict` was removed in `drizzle-kit` 1.0 (`push` now prompts on data-loss statements by default; pass `--force` to skip or `--explain` to preview).",
      fix: fixer => removePropertyFix(context.sourceCode.text, config, prop, fixer),
    });
    return;
  }
  if (key !== "driver") return;
  const value = staticString(prop.value);
  const dialect = value === undefined ? undefined : LEGACY_DRIVER_TO_DIALECT[value];
  if (dialect === undefined) return;
  context.report({
    node: prop,
    message: `\`driver: "${value}"\` was removed in \`drizzle-kit\`. Use \`dialect\` (\`"postgresql"\`, \`"mysql"\`, \`"sqlite"\`, \`"turso"\`) instead.`,
    ...(hasDialect ? {} : { fix: fixer => fixer.replaceText(prop, `dialect: "${dialect}"`) }),
  });
};

const checkDbCredentials = (context: RuleContext, config: AstNode): void => {
  const creds = unwrapExpr(propertyValue(config, "dbCredentials"));
  if (creds?.type !== "ObjectExpression") return;
  const hasUrl = propertyValue(creds, "url") !== null;
  for (const prop of creds.properties) {
    if (prop.type === "Property" && propertyKeyName(prop) === "connectionString") {
      const canRename = !hasUrl && !prop.computed && !prop.shorthand;
      context.report({
        node: prop,
        message: "`dbCredentials.connectionString` was removed in `drizzle-kit`. Use `dbCredentials.url` instead.",
        ...(canRename ? { fix: fixer => fixer.replaceText(prop.key, "url") } : {}),
      });
    }
  }
};

export const noDeprecatedKitConfig: Rule = problem(
  "Disallow removed `drizzle-kit` configuration properties (`strict`, legacy `driver`, and `dbCredentials.connectionString`) in `defineConfig()`.",
  {
    meta: { fixable: "code" },
    createOnce(context) {
      return {
        before() {
          return gate(context, "drizzle-kit") && gate(context, "strict", "driver", "connectionString");
        },
        CallExpression(node) {
          if (node.arguments.length === 0) return;
          const origin = resolveImport(context, node.callee);
          if (origin?.source !== "drizzle-kit" || origin.imported !== "defineConfig") return;

          const config = unwrapExpr(node.arguments[0]);
          if (config?.type !== "ObjectExpression") return;
          const hasDialect = propertyValue(config, "dialect") !== null;
          for (const prop of config.properties) {
            if (prop.type === "Property") checkConfigProperty(context, config, prop, hasDialect);
          }
          checkDbCredentials(context, config);
        },
      };
    },
  }
);
