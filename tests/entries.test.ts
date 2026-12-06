import { describe, expect, it } from "bun:test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { effectTs } from "../packages/lint/dist/effect-ts/index.js";
import {
  banGroups,
  core,
  coreModules,
  react,
  reactModules,
  reactNative,
  reactNativeModules,
} from "../packages/lint/dist/index.js";
import { EFFECT_NAMESPACE } from "../packages/lint/dist/lib/effect-plugin.js";
import { shortName } from "../packages/lint/dist/lib/module.js";
import type {
  ModuleManifest,
  OxlintConfig,
  ReactNativeOptions,
  RestrictedImports,
  Rule,
} from "../packages/lint/dist/lib/types.js";
import { codesFrom } from "./harness.js";
import { inDir, workspace } from "./workspace.js";

const MAX_LINES_CODE = "@ashstack/core(max-lines)";
const MAX_COMPLEXITY_CODE = "@ashstack/core(max-complexity)";

/** Room for a scoring model, and no room for the paragraph a description used to grow into. */
const MAX_DESCRIPTION = 400;

type Option = Extract<NonNullable<Rule["meta"]["schema"]>, unknown[]>[number];

/** Every option a rule declares, labelled the way the docs name it: a property key, or a position. */
const optionSchemas = (rule: Rule): [label: string, option: Option][] => {
  const { schema } = rule.meta;
  if (!Array.isArray(schema)) return [];
  const [first] = schema;
  if (schema.length === 1 && first?.type === "object" && first.properties !== undefined) {
    return Object.entries(first.properties);
  }
  return schema.map((option, index) => [`[${index}]`, option]);
};

/** `count` flat guards: a point each under cognitive complexity, a branch each under the built-in rule. */
const guards = (count: number): string =>
  `export const pick = (value: number) => {
${Array.from({ length: count }, (_, index) => `  if (value === ${index}) return ${index};`).join("\n")}
  return -1;
};
`;

/** A switch a reader takes in at a glance: one decision, however many cases it lists. */
const flatSwitch = (cases: number): string =>
  `export const weight = (value: number) => {
  switch (value) {
${Array.from({ length: cases }, (_, index) => `    case ${index}:\n      return ${index};`).join("\n")}
    default:
      return -1;
  }
};
`;

/** A screen whose styles dwarf its logic: 280 lines of file, 20 of them decisions. */
const screenWithStyleTable = (styleCount: number): string => {
  const keys = Array.from({ length: styleCount }, (_, index) => `  box${index}: { padding: ${index} },`).join("\n");
  return `import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";

export const Screen = ({ label }: { label: string }) => {
  return <View style={styles.box0}>{label}</View>;
};

const styles = StyleSheet.create(theme => ({
${keys}
}));
`;
};

const ALL_MODULES = [...coreModules, ...reactModules, ...reactNativeModules];
const FIXTURES = join(import.meta.dir, "..", "packages", "lint", "fixtures");

/** Every module toggle on. `restrictedImports` is a value, not a toggle. */
const ALL_ON: Required<Omit<ReactNativeOptions, "restrictedImports">> = {
  reactCompiler: true,
  drizzle: true,
  effectTs: true,
  zod: true,
  query: true,
  zustand: true,
  i18n: true,
  stylex: true,
  tailwind: true,
  tanstackRouter: true,
  unistyles: true,
  legendList: true,
  legendState: true,
  reanimated: true,
  turboImage: true,
  skia: true,
  keyboard: true,
  gestureHandler: true,
  worklets: true,
};
const bansOf = (config: OxlintConfig) =>
  (config.rules!["no-restricted-imports"] as [string, Required<RestrictedImports>])[1];

const ALL_OFF = Object.fromEntries(Object.keys(ALL_ON).map(key => [key, false]));

const ruleIds = (config: OxlintConfig): string[] => Object.keys(config.rules ?? {});
const customIds = (config: OxlintConfig): string[] => ruleIds(config).filter(id => id.startsWith("@ashstack/"));
/** Rules written in this repo. The vendored effect plugin wears our namespace without being one of our modules. */
const ourIds = (config: OxlintConfig): string[] =>
  customIds(config).filter(id => !id.startsWith(`${EFFECT_NAMESPACE}/`));
const namespaceOf = (id: string): string => id.slice(0, id.lastIndexOf("/"));

describe("the module registry", () => {
  it("has a unique name per module", () => {
    const names = ALL_MODULES.map(module => module.meta.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("has a unique option key per module that has one", () => {
    const options = ALL_MODULES.map(module => module.option).filter(option => option !== undefined);
    expect(new Set(options).size).toBe(options.length);
  });

  it("only uses option keys the ReactNativeOptions type declares", () => {
    for (const module of ALL_MODULES) {
      if (module.option !== undefined) expect(Object.keys(ALL_ON)).toContain(module.option);
    }
  });

  it("scopes every module name", () => {
    for (const module of ALL_MODULES) expect(module.meta.name).toMatch(/^@ashstack\/[a-z][a-z\d-]*$/);
  });

  it("gives every module an activation line for the docs", () => {
    for (const module of ALL_MODULES) expect(module.docsWhen.length).toBeGreaterThan(0);
  });

  it("names every rule in kebab-case", () => {
    for (const module of ALL_MODULES) {
      for (const name of Object.keys(module.rules)) expect(name).toMatch(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
    }
  });

  it("gives every rule a description that reads as a sentence", () => {
    for (const module of ALL_MODULES) {
      for (const [name, rule] of Object.entries(module.rules)) {
        const { description } = rule.meta.docs;
        expect(`${module.meta.name}/${name}: ${description}`).toMatch(/: [`A-Z].*\.$/s);
      }
    }
  });

  it("keeps every description short enough to read at a hover", () => {
    const overLong = ALL_MODULES.flatMap(module =>
      Object.entries(module.rules)
        .filter(([, rule]) => rule.meta.docs.description.length > MAX_DESCRIPTION)
        .map(([name, rule]) => `${module.meta.name}/${name}: ${rule.meta.docs.description.length} chars`)
    );
    expect(overLong).toEqual([]);
  });

  it("documents every option it declares, so the docs table is never blank", () => {
    const undocumented = ALL_MODULES.flatMap(module =>
      Object.entries(module.rules).flatMap(([name, rule]) =>
        optionSchemas(rule)
          .filter(([, option]) => option.default === undefined || option.description === undefined)
          .map(([option]) => `${module.meta.name}/${name} option ${option}`)
      )
    );
    expect(undocumented).toEqual([]);
  });

  it("marks every rule as a problem or a suggestion", () => {
    for (const module of ALL_MODULES) {
      for (const rule of Object.values(module.rules))
        expect(["problem", "suggestion"]).toContain(String(rule.meta.type));
    }
  });

  it("gives every rule either create or createOnce, never both", () => {
    for (const module of ALL_MODULES) {
      for (const [name, rule] of Object.entries(module.rules)) {
        const shape = { create: "create" in rule, createOnce: "createOnce" in rule };
        expect(`${name} ${JSON.stringify(shape)}`).toMatch(/(true,"createOnce":false|false,"createOnce":true)/);
      }
    }
  });

  it("gives every restricted path a message", () => {
    for (const module of ALL_MODULES) {
      for (const path of module.restrictedImports?.paths ?? []) expect(path.message.length).toBeGreaterThan(0);
    }
    for (const group of banGroups) {
      for (const path of group.restrictedImports.paths ?? []) expect(path.message.length).toBeGreaterThan(0);
    }
  });

  it("gates every ban group on at least one package", () => {
    for (const group of banGroups) expect(group.packages.length).toBeGreaterThan(0);
  });

  it("has a bad and a good fixture for every rule, and no fixture without a rule", () => {
    const wanted = ALL_MODULES.flatMap(module =>
      Object.keys(module.rules).flatMap(name => [
        `${shortName(module)}/${name}/bad.tsx`,
        `${shortName(module)}/${name}/good.tsx`,
      ])
    );
    expect(wanted.filter(relative => !existsSync(join(FIXTURES, relative)))).toEqual([]);
  });
});

describe("Effect TypeScript detection", () => {
  it("auto-enables on Effect 3 and 4 and honors the explicit override", () => {
    const paths = workspace({
      repo: {},
      "repo/v2": { dependencies: { effect: "^2.0.0" } },
      "repo/v3": { dependencies: { effect: "^3.0.0" } },
      "repo/v4": { dependencies: { effect: "^4.0.0" } },
    });
    const rule = "@ashstack/effect-ts/no-empty-race";
    expect(inDir(paths["repo/v3"]!, () => ruleIds(core()))).toContain(rule);
    expect(inDir(paths["repo/v4"]!, () => ruleIds(reactNative()))).toContain(rule);
    expect(inDir(paths["repo/v4"]!, () => ruleIds(core({ effectTs: false })))).not.toContain(rule);
    expect(inDir(paths["repo/v2"]!, () => ruleIds(core()))).not.toContain(rule);
    expect(inDir(paths.repo!, () => ruleIds(core()))).not.toContain(rule);
    expect(inDir(paths.repo!, () => ruleIds(core({ effectTs: true })))).toContain(rule);
  });
});

describe("the combined Effect preset", () => {
  it("requires the upstream plugin only when requested", () => {
    const paths = workspace({ repo: {} });
    expect(() => inDir(paths.repo!, () => effectTs())).toThrow("Install a compatible @effect/tsgo");
    expect(inDir(paths.repo!, () => core()).plugins).not.toContain("effecttsgo");
  });

  it("keeps the base's rules and combines the installed preset with ashStack's Effect rules", () => {
    const paths = workspace({ repo: {} });
    const peer = join(paths.repo!, "node_modules", "@effect", "tsgo");
    const presets = join(peer, "oxlint-presets");
    mkdirSync(presets, { recursive: true });
    writeFileSync(
      join(peer, "package.json"),
      JSON.stringify({ exports: { "./oxlint-presets/*.json": "./oxlint-presets/*.json" } })
    );
    for (const preset of ["strict", "recommended"] as const) {
      writeFileSync(
        join(presets, `${preset}.json`),
        JSON.stringify({
          options: { typeAware: true },
          plugins: ["effecttsgo"],
          rules: { "effecttsgo/floating-effect": preset === "strict" ? "error" : "warn" },
        })
      );
    }

    const [strict, recommended] = inDir(
      paths.repo!,
      () => [effectTs(), effectTs({ base: react(), preset: "recommended" })] as const
    );
    expect(strict.options?.typeAware).toBe(true);
    expect(strict.rules?.["effecttsgo/floating-effect"]).toBe("error");
    expect(strict.rules?.["effecttsgo/missing-concurrency-option"]).toBe("error");
    expect(strict.rules?.["@ashstack/effect-ts/no-empty-race"]).toBe("error");
    expect(recommended.plugins).toEqual(expect.arrayContaining(["effecttsgo", "react"]));
    expect(recommended.rules?.["effecttsgo/floating-effect"]).toBe("warn");
    expect(recommended.rules?.["effecttsgo/missing-concurrency-option"]).toBeUndefined();
  });
});

describe("entry layering", () => {
  it("gives react every rule core sets", () => {
    expect(ruleIds(react())).toEqual(expect.arrayContaining(ruleIds(core())));
  });

  it("gives react-native every rule react sets", () => {
    expect(ruleIds(reactNative())).toEqual(expect.arrayContaining(ruleIds(react())));
  });

  it("gives react every plugin core loads", () => {
    expect(react().plugins).toEqual(expect.arrayContaining(core().plugins ?? []));
  });

  it("adds react and jsx-a11y at the react entry", () => {
    expect(react().plugins).toEqual(expect.arrayContaining(["react", "jsx-a11y"]));
    expect(core().plugins).not.toContain("react");
  });

  it("accumulates overrides rather than replacing them", () => {
    expect((reactNative().overrides ?? []).length).toBeGreaterThan((react().overrides ?? []).length);
    expect((react().overrides ?? []).length).toBeGreaterThan((core().overrides ?? []).length);
  });

  it("adds the __DEV__ global only at the react-native entry", () => {
    expect(reactNative().globals).toMatchObject({ __DEV__: "readonly" });
    expect(react().globals?.__DEV__).toBeUndefined();
  });

  it("configures import bans on react when legendState or restrictedImports is active, and always on react-native", () => {
    expect(reactNative().rules?.["no-restricted-imports"]).toBeDefined();
    expect(react().rules?.["no-restricted-imports"]).toBeUndefined();
    expect(core().rules?.["no-restricted-imports"]).toBeUndefined();

    const withLegend = react({ legendState: true });
    expect(withLegend.rules?.["@ashstack/legend-state/naming"]).toBe("error");
    expect(bansOf(withLegend).paths.some(p => p.name === "@legendapp/state/react")).toBe(true);
    expect(react({ legendState: false }).rules?.["no-restricted-imports"]).toBeUndefined();

    const withCustom = react({ restrictedImports: { paths: [{ name: "moment", message: "Use Intl." }] } });
    expect(bansOf(withCustom).paths.some(p => p.name === "moment")).toBe(true);
  });

  it("auto-enables drizzle rules on drizzle-orm 1+ and skips 0.x", () => {
    const paths = workspace({
      repo: {},
      "repo/v0": { dependencies: { "drizzle-orm": "^0.44.0" } },
      "repo/v1": { dependencies: { "drizzle-orm": "1.0.0-rc.6" } },
    });
    const rule = "@ashstack/drizzle/enforce-delete-with-where";
    expect(inDir(paths["repo/v1"]!, () => ruleIds(core()))).toContain(rule);
    expect(inDir(paths["repo/v1"]!, () => ruleIds(react()))).toContain(
      "@ashstack/drizzle/no-concurrent-transaction-queries"
    );
    expect(inDir(paths["repo/v1"]!, () => ruleIds(core({ drizzle: false })))).not.toContain(rule);
    expect(inDir(paths["repo/v0"]!, () => ruleIds(core()))).not.toContain(rule);
    expect(inDir(paths.repo!, () => ruleIds(core()))).not.toContain(rule);
    expect(inDir(paths.repo!, () => ruleIds(core({ drizzle: true })))).toContain(rule);
  });

  it("ignores native build output only at the react-native entry", () => {
    expect(reactNative().ignorePatterns).toEqual(["**/.expo/**", "**/android/**", "**/ios/**"]);
    expect(react().ignorePatterns).toBeUndefined();
  });

  it("caps file length at the rule's own default in core, and tighter from the react entry down", () => {
    expect(core().rules?.["@ashstack/core/max-lines"]).toBe("error");
    expect(react().rules?.["@ashstack/core/max-lines"]).toEqual(["error", 250]);
    expect(reactNative().rules?.["@ashstack/core/max-lines"]).toEqual(["error", 250]);
  });

  it("leaves the built-in max-lines off, since the custom rule replaces it", () => {
    expect(core().rules?.["max-lines"]).toBeUndefined();
    expect(reactNative().rules?.["max-lines"]).toBeUndefined();
  });

  it("caps complexity at the rule's own default in core, and tighter from the react entry down", () => {
    expect(core().rules?.["@ashstack/core/max-complexity"]).toBe("error");
    expect(react().rules?.["@ashstack/core/max-complexity"]).toEqual(["error", 10]);
    expect(reactNative().rules?.["@ashstack/core/max-complexity"]).toEqual(["error", 10]);
  });

  it("leaves the built-in complexity off, since the custom rule replaces it", () => {
    expect(core().rules?.complexity).toBeUndefined();
    expect(reactNative().rules?.complexity).toBeUndefined();
  });

  it("reports a function past the cap through the entry, not just in the module", async () => {
    expect(await codesFrom(core(), guards(16))).toContain(MAX_COMPLEXITY_CODE);
  });

  it("says nothing about a long flat switch, which the built-in complexity rule read as 20 decisions", async () => {
    const codes = await codesFrom(core(), flatSwitch(20));
    expect(codes).not.toContain(MAX_COMPLEXITY_CODE);
    expect(codes).not.toContain("eslint(complexity)");
  });

  it("lets a colocated stylesheet run long without spending the file's budget", async () => {
    const codes = await codesFrom(reactNative(), screenWithStyleTable(400));
    expect(codes).not.toContain(MAX_LINES_CODE);
  });

  it("still reports the same file once its own code passes the cap", async () => {
    const padded = `${screenWithStyleTable(400)}\n${Array.from(
      { length: 260 },
      (_, index) => `export const value${index} = ${index};`
    ).join("\n")}\n`;
    const codes = await codesFrom(reactNative(), padded);
    expect(codes).toContain(MAX_LINES_CODE);
  });

  it("loads no duplicate plugin file", () => {
    const plugins = (reactNative(ALL_ON).jsPlugins ?? []).map(plugin => JSON.stringify(plugin));
    expect(new Set(plugins).size).toBe(plugins.length);
  });
});

describe("entry purity", () => {
  it.each([
    ["core", core],
    ["react", react],
    ["react-native", reactNative],
  ])("gives %s the same config on every call", (_name, entry) => {
    expect(entry(ALL_ON)).toEqual(entry(ALL_ON));
  });

  it("is unaffected by a caller mutating a previous result", () => {
    const first = reactNative(ALL_ON);
    first.rules!.eqeqeq = "off";
    (first.plugins as string[]).push("bogus");
    expect(reactNative(ALL_ON).rules?.eqeqeq).not.toBe("off");
    expect(reactNative(ALL_ON).plugins).not.toContain("bogus");
  });
});

describe("the react-compiler toggle", () => {
  /** Every rule that only ever reports "allocated during render, so its identity changes". */
  const IDENTITY_RULES = [
    "react-perf/jsx-no-jsx-as-prop",
    "react-perf/jsx-no-new-array-as-prop",
    "react-perf/jsx-no-new-function-as-prop",
    "react-perf/jsx-no-new-object-as-prop",
    "react/jsx-no-constructed-context-values",
    "react/no-object-type-as-default-prop",
  ];

  it("names every react-perf rule, so the perf category cannot smuggle one in", () => {
    expect(ruleIds(react()).filter(id => id.startsWith("react-perf/")).length).toBe(4);
  });

  it("silences them by default, since the compiler memoises what they report", () => {
    const rules = react().rules ?? {};
    for (const id of IDENTITY_RULES) expect(rules[id]).toBe("off");
  });

  it("puts them back when the compiler is off, at every entry", () => {
    for (const entry of [react, reactNative]) {
      const rules = entry({ reactCompiler: false }).rules ?? {};
      for (const id of IDENTITY_RULES) expect(rules[id]).toBe("error");
    }
  });

  it("asks a hand-written memo to justify itself whatever the dependency list says", () => {
    expect(reactNative().rules?.["@ashstack/react-native/no-manual-memo"]).toBe("error");
  });

  it("stops asking when there is no compiler", () => {
    expect(reactNative({ reactCompiler: false }).rules?.["@ashstack/react-native/no-manual-memo"]).toBe("off");
  });

  it("leaves the identity rules the compiler does not fix alone", () => {
    for (const config of [react(), react({ reactCompiler: false })]) {
      expect(config.rules?.["react/no-unstable-nested-components"]).toEqual(["error", { allowAsProps: true }]);
      expect(config.rules?.["react/exhaustive-deps"]).toBe("error");
    }
  });
});

describe("module toggles", () => {
  it("turns every library namespace off together", () => {
    const namespaces = new Set(ourIds(reactNative(ALL_OFF)).map(namespaceOf));
    expect([...namespaces].toSorted()).toEqual(["@ashstack/core", "@ashstack/react", "@ashstack/react-native"]);
  });

  it("turns every library namespace on together", () => {
    const namespaces = new Set(ourIds(reactNative(ALL_ON)).map(namespaceOf));
    for (const module of ALL_MODULES) {
      if (Object.keys(module.rules).length > 0) expect(namespaces).toContain(module.meta.name);
    }
  });

  it("turns one module off without touching the others", () => {
    const withoutUnistyles = customIds(reactNative({ ...ALL_ON, unistyles: false })).map(namespaceOf);
    expect(withoutUnistyles).not.toContain("@ashstack/unistyles");
    expect(withoutUnistyles).toContain("@ashstack/reanimated");
  });

  it("runs StyleX rules only when StyleX is enabled", async () => {
    const source =
      'import * as stylex from "@stylexjs/stylex"; const styles = stylex.create({ box: { color: "red", bogusProperty: 1 } });';
    const defaultCodes = await codesFrom(react(), source);
    const disabledCodes = await codesFrom(react({ stylex: false }), source);
    const enabledCodes = await codesFrom(react({ stylex: true }), source);
    for (const codes of [defaultCodes, disabledCodes]) {
      expect(codes).not.toContain("@ashstack/stylex(require-tokens)");
      expect(codes).not.toContain("@stylexjs(valid-styles)");
    }
    expect(enabledCodes).toContain("@ashstack/stylex(require-tokens)");
    expect(enabledCodes).toContain("@stylexjs(valid-styles)");
  });

  it("adds a project's own import bans to the shipped ones instead of replacing them", () => {
    const shipped = bansOf(reactNative(ALL_ON));
    const added = bansOf(
      reactNative({
        ...ALL_ON,
        restrictedImports: {
          paths: [{ name: "lodash", message: "Use the standard library." }],
          patterns: [{ group: ["@/legacy/*"], message: "Import from the new module." }],
        },
      })
    );
    expect(added.paths).toEqual([...shipped.paths, { name: "lodash", message: "Use the standard library." }]);
    expect(added.patterns).toEqual([
      ...shipped.patterns,
      { group: ["@/legacy/*"], message: "Import from the new module." },
    ]);
  });

  it("lifts only the allowed names, only in the allowed files", async () => {
    const config = reactNative({
      ...ALL_ON,
      restrictedImports: { allow: [{ files: ["**/case.tsx"], from: "react-native", importNames: ["FlatList"] }] },
    });
    const restricted = (codes: string[]) => codes.filter(code => code === "eslint(no-restricted-imports)").length;
    expect(restricted(await codesFrom(config, 'import { FlatList } from "react-native";\n'))).toBe(0);
    expect(restricted(await codesFrom(config, 'import { FlatList, SectionList } from "react-native";\n'))).toBe(1);
    expect(restricted(await codesFrom(reactNative(ALL_ON), 'import { FlatList } from "react-native";\n'))).toBe(1);
  });

  const lodash = { name: "lodash", message: "Use the standard library." };
  const restricted = (codes: string[]) => codes.filter(code => code === "eslint(no-restricted-imports)").length;

  it("lifts names from a whole-module ban", async () => {
    const partial = reactNative({
      ...ALL_ON,
      restrictedImports: {
        paths: [lodash],
        allow: [{ files: ["**/case.tsx"], from: "lodash", importNames: ["debounce"] }],
      },
    });
    expect(restricted(await codesFrom(partial, 'import { debounce } from "lodash";\n'))).toBe(0);
    expect(restricted(await codesFrom(partial, 'import { chunk } from "lodash";\n'))).toBe(1);
  });

  it("combines allowances on the same files", async () => {
    const both = reactNative({
      ...ALL_ON,
      restrictedImports: {
        paths: [lodash],
        allow: [
          { files: ["**/case.tsx"], from: "react-native", importNames: ["FlatList"] },
          { files: ["**/case.tsx"], from: "lodash" },
        ],
      },
    });
    const code = 'import { FlatList } from "react-native";\nimport { chunk } from "lodash";\n';
    expect(restricted(await codesFrom(both, code))).toBe(0);
  });

  it("lifts every ban on a module when the allowance names none", () => {
    const config = reactNative({
      ...ALL_ON,
      restrictedImports: { allow: [{ files: ["src/host/**"], from: "react-native" }] },
    });
    const override = config.overrides?.find(entry => entry.files.includes("src/host/**"));
    const [, lifted] = override!.rules!["no-restricted-imports"] as [string, { paths: { name: string }[] }];
    expect(lifted.paths.some(path => path.name === "react-native")).toBe(false);
    expect(bansOf(config).paths.some(path => path.name === "react-native")).toBe(true);
  });

  it("drops a module's import bans along with its rules", () => {
    const [, withoutUnistyles] = reactNative({ ...ALL_ON, unistyles: false }).rules!["no-restricted-imports"] as [
      string,
      { paths: { name: string }[] },
    ];
    const [, withUnistyles] = reactNative(ALL_ON).rules!["no-restricted-imports"] as [
      string,
      { paths: { name: string }[] },
    ];
    expect(withoutUnistyles.paths.length).toBeLessThan(withUnistyles.paths.length);
  });

  it("keeps a module's rules out of the react entry when the module is react-native only", () => {
    expect(customIds(react(ALL_ON)).map(namespaceOf)).not.toContain("@ashstack/unistyles");
  });

  it("leaves every defaultOff rule out of the default config", () => {
    const enabled = new Set(customIds(reactNative(ALL_ON)));
    for (const module of ALL_MODULES) {
      for (const [name, rule] of Object.entries(module.rules)) {
        if (rule.meta.defaultOff) expect(enabled).not.toContain(`${module.meta.name}/${name}`);
      }
    }
  });

  it("sets every enabled custom rule to error", () => {
    const rules = reactNative(ALL_ON).rules ?? {};
    for (const id of ourIds(reactNative(ALL_ON))) {
      const setting = rules[id];
      expect(Array.isArray(setting) ? setting[0] : setting).toBe("error");
    }
  });

  it("gives every custom rule id a namespace matching its module", () => {
    // what: `@ashstack/effects` is the vendored plugin registered under our namespace, not a module of ours
    const moduleNames: string[] = [EFFECT_NAMESPACE, ...ALL_MODULES.map((module: ModuleManifest) => module.meta.name)];
    for (const id of ourIds(reactNative(ALL_ON))) {
      expect(moduleNames).toContain(namespaceOf(id));
    }
  });
});
