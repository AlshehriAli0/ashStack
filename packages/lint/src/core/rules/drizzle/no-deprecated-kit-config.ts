import { gate, problem, propertyKeyName, propertyValue, staticString, unwrapExpr } from "../../../lib/ast.js";
import type { AstNode, Rule, RuleContext } from "../../../lib/types.js";
import { resolveImport } from "./shared.js";

const LEGACY_DRIVERS = new Set(["pg", "mysql2", "better-sqlite", "turso", "libsql"]);

const checkConfigProperty = (context: RuleContext, prop: Extract<AstNode, { type: "Property" }>): void => {
  const key = propertyKeyName(prop);
  if (key === "strict") {
    context.report({
      node: prop,
      message:
        "`strict` was removed in `drizzle-kit` 1.0 (`push` now prompts on data-loss statements by default; pass `--force` to skip or `--explain` to preview).",
    });
    return;
  }
  if (key !== "driver") return;
  const value = staticString(prop.value);
  if (value !== undefined && LEGACY_DRIVERS.has(value)) {
    context.report({
      node: prop,
      message: `\`driver: "${value}"\` was removed in \`drizzle-kit\`. Use \`dialect\` (\`"postgresql"\`, \`"mysql"\`, \`"sqlite"\`, \`"turso"\`) instead.`,
    });
  }
};

const checkDbCredentials = (context: RuleContext, config: AstNode): void => {
  const creds = unwrapExpr(propertyValue(config, "dbCredentials"));
  if (creds?.type !== "ObjectExpression") return;
  for (const prop of creds.properties) {
    if (prop.type === "Property" && propertyKeyName(prop) === "connectionString") {
      context.report({
        node: prop,
        message: "`dbCredentials.connectionString` was removed in `drizzle-kit`. Use `dbCredentials.url` instead.",
      });
    }
  }
};

export const noDeprecatedKitConfig: Rule = problem(
  "Disallow removed `drizzle-kit` configuration properties (`strict`, legacy `driver`, and `dbCredentials.connectionString`) in `defineConfig()`.",
  {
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
          for (const prop of config.properties) {
            if (prop.type === "Property") checkConfigProperty(context, prop);
          }
          checkDbCredentials(context, config);
        },
      };
    },
  }
);
