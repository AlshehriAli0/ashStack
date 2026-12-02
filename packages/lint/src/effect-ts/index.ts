import { createRequire } from "node:module";
import { join } from "node:path";

import core from "../core/index.js";
import { mergeConfigs } from "../lib/merge.js";
import { composeModules } from "../lib/module.js";
import { coreRegistry } from "../lib/registry.js";
import type { OxlintConfig, RuleMap } from "../lib/types.js";

export interface EffectTsOptions {
  /** Defaults to core(). Supply react(), reactNative(), or a flat workspace config for another base. */
  base?: OxlintConfig;
  /** Use the strict upstream preset by default. Recommended keeps upstream severities. */
  preset?: "recommended" | "strict";
}

const effectModules = coreRegistry.filter(module => module.option === "effectTs");

const STRICT_RULES: RuleMap = {
  "effecttsgo/effect-try-without-catch": "error",
  "effecttsgo/global-console-in-effect": "error",
  "effecttsgo/global-date-in-effect": "error",
  "effecttsgo/global-random-in-effect": "error",
  "effecttsgo/global-timers-in-effect": "error",
  "effecttsgo/missing-concurrency-option": "error",
  "effecttsgo/process-env-in-effect": "error",
  "effecttsgo/promise-all-in-effect": "error",
  "effecttsgo/promise-race-in-effect": "error",
  "effecttsgo/strict-effect-provide": "error",
};

/** A combined ashStack and Effect configuration. Run it with `effect-tsgo oxlint` and compatible tool versions. */
const effectTs = ({ base, preset = "strict" }: EffectTsOptions = {}): OxlintConfig => {
  const require = createRequire(join(process.cwd(), "package.json"));
  const specifier = `@effect/tsgo/oxlint-presets/${preset}.json`;
  let upstream: OxlintConfig;
  try {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    upstream = require(specifier) as OxlintConfig;
  } catch (cause) {
    throw new Error(`Could not load ${specifier}. Install a compatible @effect/tsgo in the lint workspace.`, { cause });
  }

  const { jsPlugins, rules } = composeModules(effectModules, { effectTs: true });
  const combined = mergeConfigs({ jsPlugins, rules }, base ?? core());

  return mergeConfigs(combined, {
    ...upstream,
    options: { ...combined.options, ...upstream.options },
    rules: { ...upstream.rules, ...(preset === "strict" ? STRICT_RULES : {}) },
  });
};

export { effectTs };
export default effectTs;
