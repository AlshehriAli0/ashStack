import { gate, problem, propertyValue, staticString, unwrapExpr } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { resolveImport } from "./shared.js";

const REMOTE_URI_RE = /^(?:postgres(?:ql)?|mysql|mariadb|mssql|singlestore|libsql|https?):\/\//i;
const SECRET_KEYS = ["password", "authToken", "token"] as const;

export const noHardcodedConfigCredentials: Rule = problem(
  "Disallow hardcoded database connection URLs or passwords in `drizzle-kit` `defineConfig({ dbCredentials })`.",
  {
    createOnce(context) {
      return {
        before() {
          return gate(context, "dbCredentials") && gate(context, "drizzle-kit");
        },
        CallExpression(node) {
          if (node.arguments.length === 0) return;
          const origin = resolveImport(context, node.callee);
          if (origin?.source !== "drizzle-kit" || origin.imported !== "defineConfig") return;

          const creds = unwrapExpr(propertyValue(unwrapExpr(node.arguments[0]), "dbCredentials"));
          if (creds?.type !== "ObjectExpression") return;

          const urlVal = propertyValue(creds, "url");
          const urlStr = staticString(urlVal);
          if (urlVal && urlStr !== undefined && REMOTE_URI_RE.test(urlStr.trim())) {
            context.report({
              node: urlVal,
              message:
                "Do not hardcode database connection URLs in `drizzle.config`. Read `dbCredentials.url` from an environment variable (e.g. `process.env.DATABASE_URL`).",
            });
          }

          for (const key of SECRET_KEYS) {
            const val = propertyValue(creds, key);
            const str = staticString(val);
            if (val && str !== undefined && str.length > 0) {
              context.report({
                node: val,
                message: `Do not hardcode \`dbCredentials.${key}\` in \`drizzle.config\`. Read it from an environment variable instead.`,
              });
            }
          }
        },
      };
    },
  }
);
