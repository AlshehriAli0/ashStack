import { createEnforceWhereRule } from "./shared.js";

export const enforceUpdateWithWhere = createEnforceWhereRule(
  "update",
  "Require a `.where()` clause on Drizzle `.update()` calls so every row in a table cannot be overwritten by accident.",
  "Call `.where(...)` on `.update(...)` so this query cannot overwrite every row in the table."
);
