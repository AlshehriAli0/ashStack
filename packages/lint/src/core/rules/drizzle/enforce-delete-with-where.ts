import { createEnforceWhereRule } from "./shared.js";

export const enforceDeleteWithWhere = createEnforceWhereRule(
  "delete",
  "Require a `.where()` clause on Drizzle `.delete()` calls so a table cannot be wiped by accident.",
  "Call `.where(...)` on `.delete(...)` so this query cannot delete every row in the table."
);
