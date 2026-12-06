import { defineModule } from "../../../lib/module.js";
import { enforceDeleteWithWhere } from "./enforce-delete-with-where.js";
import { enforceUpdateWithWhere } from "./enforce-update-with-where.js";
import { noAsyncDefaultFn } from "./no-async-default-fn.js";
import { noChainedWhere } from "./no-chained-where.js";
import { noConcurrentTransactionQueries } from "./no-concurrent-transaction-queries.js";
import { noDeprecatedKitConfig } from "./no-deprecated-kit-config.js";
import { noHardcodedConfigCredentials } from "./no-hardcoded-config-credentials.js";
import { noMismatchedMigratorImport } from "./no-mismatched-migrator-import.js";
import { noMixedRelationalColumns } from "./no-mixed-relational-columns.js";
import { noOuterDbInTransaction } from "./no-outer-db-in-transaction.js";
import { noPrepareInFunction } from "./no-prepare-in-function.js";
import { noRawRowLock } from "./no-raw-row-lock.js";
import { noRawSqlInterpolation } from "./no-raw-sql-interpolation.js";
import { noUnboundedVarchar } from "./no-unbounded-varchar.js";
import { noUndefinedInRelationalWhere } from "./no-undefined-in-relational-where.js";
import { noUnmappedSqlAggregate } from "./no-unmapped-sql-aggregate.js";
import { noUnsafeRlsSessionSet } from "./no-unsafe-rls-session-set.js";
import { preferIdentityOverSerial } from "./prefer-identity-over-serial.js";
import { preferJsonbOverJson } from "./prefer-jsonb-over-json.js";
import { preferTableConfigArray } from "./prefer-table-config-array.js";
import { requireDistinctOnOrderBy } from "./require-distinct-on-order-by.js";
import { requireExplicitOnDelete } from "./require-explicit-on-delete.js";
import { requireExportedSchema } from "./require-exported-schema.js";
import { requireForeignKeyIndex } from "./require-foreign-key-index.js";
import { requireReturningOnDestructuredMutation } from "./require-returning-on-destructured-mutation.js";
import { requireTimestampWithTimezone } from "./require-timestamp-with-timezone.js";
import { requireTypedCustomType } from "./require-typed-custom-type.js";
import { requireTypedJsonb } from "./require-typed-jsonb.js";
import { requireTypedSql } from "./require-typed-sql.js";

export default defineModule({
  meta: { name: "@ashstack/drizzle" },
  url: import.meta.url,
  packages: ["drizzle-orm"],
  minMajor: 1,
  option: "drizzle",
  docsWhen: "auto-enabled when `drizzle-orm` 1 or later is a dependency",
  rules: {
    "enforce-delete-with-where": enforceDeleteWithWhere,
    "enforce-update-with-where": enforceUpdateWithWhere,
    "no-async-default-fn": noAsyncDefaultFn,
    "no-chained-where": noChainedWhere,
    "no-concurrent-transaction-queries": noConcurrentTransactionQueries,
    "no-deprecated-kit-config": noDeprecatedKitConfig,
    "no-hardcoded-config-credentials": noHardcodedConfigCredentials,
    "no-mismatched-migrator-import": noMismatchedMigratorImport,
    "no-mixed-relational-columns": noMixedRelationalColumns,
    "no-outer-db-in-transaction": noOuterDbInTransaction,
    "no-prepare-in-function": noPrepareInFunction,
    "no-raw-row-lock": noRawRowLock,
    "no-raw-sql-interpolation": noRawSqlInterpolation,
    "no-unbounded-varchar": noUnboundedVarchar,
    "no-undefined-in-relational-where": noUndefinedInRelationalWhere,
    "no-unmapped-sql-aggregate": noUnmappedSqlAggregate,
    "no-unsafe-rls-session-set": noUnsafeRlsSessionSet,
    "prefer-identity-over-serial": preferIdentityOverSerial,
    "prefer-jsonb-over-json": preferJsonbOverJson,
    "prefer-table-config-array": preferTableConfigArray,
    "require-distinct-on-order-by": requireDistinctOnOrderBy,
    "require-explicit-on-delete": requireExplicitOnDelete,
    "require-exported-schema": requireExportedSchema,
    "require-foreign-key-index": requireForeignKeyIndex,
    "require-returning-on-destructured-mutation": requireReturningOnDestructuredMutation,
    "require-timestamp-with-timezone": requireTimestampWithTimezone,
    "require-typed-custom-type": requireTypedCustomType,
    "require-typed-jsonb": requireTypedJsonb,
    "require-typed-sql": requireTypedSql,
  },
  restrictedImports: {
    paths: [
      {
        name: "drizzle-orm",
        importNames: ["relations"],
        message:
          "Use `defineRelations` (or `defineRelationsPart`) from `drizzle-orm` instead of `relations`; Drizzle 1.0 removed Relational Queries v1.",
      },
      {
        name: "drizzle-orm/relations",
        importNames: ["relations"],
        message:
          "Use `defineRelations` (or `defineRelationsPart`) from `drizzle-orm` instead of `relations`; Drizzle 1.0 removed Relational Queries v1.",
      },
      {
        name: "drizzle-orm/_relations",
        message:
          "Do not import from `drizzle-orm/_relations`; migrate legacy `relations()` definitions to `defineRelations` from `drizzle-orm` so Drizzle 1.0 `db.query` works.",
      },
      {
        name: "drizzle-zod",
        message:
          "Import from `drizzle-orm/zod` instead of `drizzle-zod`; Drizzle 1.0 consolidated validator packages into `drizzle-orm`.",
      },
      {
        name: "drizzle-valibot",
        message:
          "Import from `drizzle-orm/valibot` instead of `drizzle-valibot`; Drizzle 1.0 consolidated validator packages into `drizzle-orm`.",
      },
      {
        name: "drizzle-typebox",
        message:
          "Import from `drizzle-orm/typebox` (or `drizzle-orm/typebox-legacy`) instead of `drizzle-typebox`; Drizzle 1.0 consolidated validator packages into `drizzle-orm`.",
      },
      {
        name: "drizzle-arktype",
        message:
          "Import from `drizzle-orm/arktype` instead of `drizzle-arktype`; Drizzle 1.0 consolidated validator packages into `drizzle-orm`.",
      },
    ],
  },
});
