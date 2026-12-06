import { defineModule } from "../../../lib/module.js";
import { forwardFetchSignal } from "./forward-fetch-signal.js";
import { httpApiEmptySchemaLast } from "./http-api-empty-schema-last.js";
import { noAsyncEffectCallback } from "./no-async-effect-callback.js";
import { noDefaultAbortSignal } from "./no-default-abort-signal.js";
import { noDetachedFork } from "./no-detached-fork.js";
import { noEagerSideEffects } from "./no-eager-side-effects.js";
import { noEmptyRace } from "./no-empty-race.js";
import { noEmptyRetryPolicy } from "./no-empty-retry-policy.js";
import { noModuleScopeRun } from "./no-module-scope-run.js";
import { noThrowInEffect } from "./no-throw-in-effect.js";
import { requireMaxBodySizeOnRawRead } from "./require-max-body-size-on-raw-read.js";

export default defineModule({
  meta: { name: "@ashstack/effect-ts" },
  url: import.meta.url,
  packages: ["effect"],
  minMajor: 3,
  option: "effectTs",
  docsWhen: "auto-enabled when Effect 3 or later is a dependency",
  rules: {
    "forward-fetch-signal": forwardFetchSignal,
    "http-api-empty-schema-last": httpApiEmptySchemaLast,
    "no-async-effect-callback": noAsyncEffectCallback,
    "no-default-abort-signal": noDefaultAbortSignal,
    "no-detached-fork": noDetachedFork,
    "no-eager-side-effects": noEagerSideEffects,
    "no-empty-race": noEmptyRace,
    "no-empty-retry-policy": noEmptyRetryPolicy,
    "no-module-scope-run": noModuleScopeRun,
    "no-throw-in-effect": noThrowInEffect,
    "require-max-body-size-on-raw-read": requireMaxBodySizeOnRawRead,
  },
});
