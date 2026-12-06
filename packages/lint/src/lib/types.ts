import type { OxlintConfig as OxlintNativeConfig } from "oxlint";
import type { RuleTester } from "oxlint/plugins-dev";

type OxRule = Parameters<RuleTester["run"]>[1];
type CreateRule = Extract<OxRule, { create: unknown }>;
type CreateOnceRule = Extract<OxRule, { createOnce: unknown }>;
type OxVisitor = ReturnType<CreateRule["create"]>;

/** A node in the AST oxlint hands JS plugins: a discriminated union on ESTree `type` names. */
export type AstNode = Parameters<NonNullable<OxVisitor[string]>>[0];

/** What a rule receives: `options`, `sourceCode`, `report`, `filename`. */
export type RuleContext = Parameters<CreateRule["create"]>[0];

export type Visitor = OxVisitor;

export type Scope = ReturnType<RuleContext["sourceCode"]["getScope"]>;

/** A binding in a `Scope`, with every reference to it. */
export type Variable = Scope["variables"][number];

/**
 * oxlint's rule metadata plus the two fields this package reads: `defaultOff`
 * for rules a consumer opts into, `packages` for a rule gated on a dependency
 * of its own. Rule docs are required here — RULES.md is generated from them.
 */
export type RuleMeta = NonNullable<CreateRule["meta"]> & {
  docs: { description: string };
  defaultOff?: boolean;
  packages?: string[];
};

export type Rule = OxRule & { meta: RuleMeta };

/** A rule without its docs: what `problem()` takes before it adds the description. */
export type RuleBody = (Pick<CreateRule, "create"> | { createOnce: CreateOnceRule["createOnce"] }) & {
  meta?: Partial<RuleMeta>;
};

export interface RestrictedPath {
  name: string;
  importNames?: string[];
  /** On a whole-module ban: the names still allowed. */
  allowImportNames?: string[];
  message: string;
}

export interface RestrictedPattern {
  group: string[];
  message: string;
}

export interface RestrictedImports {
  paths?: RestrictedPath[];
  patterns?: RestrictedPattern[];
}

/** Files where some of the shipped or added import bans do not apply. */
export interface ImportAllowance {
  /** Globs, as in an oxlint `overrides` entry. */
  files: string[];
  /** The module whose bans are lifted there. */
  from: string;
  /** Only these names; leave it out to lift every ban on `from`. */
  importNames?: string[];
}

/** A project's own import bans, merged into the ones the enabled modules ship. */
export interface ConsumerRestrictedImports extends RestrictedImports {
  allow?: ImportAllowance[];
}

/**
 * A module is the unit of rule organization: one rule namespace, one plugin
 * file, one optional toggle. The default export of a module's index file IS
 * the oxlint plugin (meta + rules); the extra fields make it the single
 * source of truth for detection, bans, and docs (oxlint ignores them).
 */
export interface ModuleManifest {
  meta: { name: `@ashstack/${string}` };
  rules: Record<string, Rule>;
  /** import.meta.url of the module file — how entries hand oxlint an absolute plugin path */
  url: string;
  /** enable when one of these is a dependency; absent = always on */
  packages?: string[];
  /** and only at this major of that dependency or later, installed or else declared */
  minMajor?: number;
  /** key in the entry options that forces the module on/off; absent = auto-only */
  option?: string;
  /** activation line for RULES.md, e.g. "auto-enabled when `zod` is a dependency" */
  docsWhen: string;
  /** import bans that ship with (and only with) this module */
  restrictedImports?: RestrictedImports;
}

/**
 * What a config needs from a module: the plugin file to hand oxlint, and the
 * two flags per rule that decide whether it is on. Generated into
 * `lib/registry.ts` from the manifests, so a config never imports rule code
 * that oxlint is going to load from the path anyway.
 */
export interface ModuleMeta {
  meta: { name: `@ashstack/${string}` };
  /** Absolute URL of the module's plugin file. */
  url: string;
  /** Enable when one of these is a dependency; absent = always on. */
  packages?: string[];
  /** And only at this major of that dependency or later, installed or else declared. */
  minMajor?: number;
  /** Key in the entry options that forces the module on/off; absent = auto-only. */
  option?: string;
  restrictedImports?: RestrictedImports;
  /** Rule name to the flags that gate it: off unless asked for, or gated on its own dependency. */
  rules: Record<string, { defaultOff?: boolean; packages?: string[] }>;
}

/** A ban-only group: import bans gated on a library, with no rules of its own. */
export interface BanGroup {
  packages: string[];
  restrictedImports: RestrictedImports;
}

export type CoreOptions = {
  /** [`@ashstack/drizzle/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/drizzle.md#ashstackdrizzle) + legacy `relations` ban — detected from `drizzle-orm` 1 or later */
  drizzle?: boolean;
  /** Effect TypeScript rules — detected from Effect 3 or later. */
  effectTs?: boolean;
  /** [`@ashstack/zod/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/zod.md#ashstackzod) — detected from `zod` */
  zod?: boolean;
  /**
   * Your own import bans, added to the ones the enabled modules ship. A
   * `no-restricted-imports` entry in your `rules` block replaces the shipped
   * bans instead, so add bans here. `allow` lifts bans in some files only.
   */
  restrictedImports?: ConsumerRestrictedImports;
};

export type ReactOptions = CoreOptions & {
  /**
   * Is the React Compiler on? Defaults to `true` — every other React setting here assumes it.
   * Set `false` and the four [`react-perf/` inline-prop rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/entries/react.md#react)
   * come back on, since without the compiler a fresh object, array, function or element in a prop really does re-render the child.
   */
  reactCompiler?: boolean;
  /** [`@ashstack/query/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/query.md#ashstackquery) — detected from `@tanstack/react-query` */
  query?: boolean;
  /** [`@ashstack/zustand/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/zustand.md#ashstackzustand) — detected from `zustand` */
  zustand?: boolean;
  /** [`@ashstack/legend-state/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/legend-state.md#ashstacklegend-state) + use$/useSelector ban — `@legendapp/state` */
  legendState?: boolean;
  /** [`@ashstack/i18n/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/i18n.md#ashstacki18n) — detected from i18next/lingui/react-intl/use-intl/next-intl/expo-localization */
  i18n?: boolean;
  /** [`@ashstack/stylex/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/stylex.md#ashstackstylex) — detected from `@stylexjs/stylex` */
  stylex?: boolean;
  /** [`@ashstack/tailwind/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/tailwind.md#ashstacktailwind) — detected from `tailwindcss` */
  tailwind?: boolean;
  /** [`@ashstack/tanstack-router/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/tanstack-router.md#ashstacktanstack-router) — detected from `@tanstack/react-router` */
  tanstackRouter?: boolean;
};

/**
 * Every toggle is a rule module — one rule namespace each. Import bans and
 * package-gated single rules are auto-detect only; disable individual rules
 * by name in your `rules` block.
 */
export type ReactNativeOptions = ReactOptions & {
  /** [`@ashstack/unistyles/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/unistyles.md#ashstackunistyles) + StyleSheet/Dimensions/SafeArea import bans — `react-native-unistyles` */
  unistyles?: boolean;
  /** [`@ashstack/legend-list/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/legend-list.md#ashstacklegend-list) + FlatList/FlashList bans — `@legendapp/list` */
  legendList?: boolean;
  /** [`@ashstack/reanimated/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/reanimated.md#ashstackreanimated) + Animated/runOnJS bans — `react-native-reanimated` */
  reanimated?: boolean;
  /** [`@ashstack/turbo-image/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/turbo-image.md#ashstackturbo-image) — `react-native-turbo-image` */
  turboImage?: boolean;
  /** [`@ashstack/skia/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/skia.md#ashstackskia) — `@shopify/react-native-skia` */
  skia?: boolean;
  /** [`@ashstack/keyboard` import bans](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/keyboard.md#ashstackkeyboard) — `react-native-keyboard-controller` */
  keyboard?: boolean;
  /** [`@ashstack/gesture-handler` import bans](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/gesture-handler.md#ashstackgesture-handler) on the Gesture Handler 2 API — `react-native-gesture-handler` 3 or later */
  gestureHandler?: boolean;
  /** [`@ashstack/worklets/` rules](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/rules/worklets.md#ashstackworklets) — `react-native-worklets` */
  worklets?: boolean;
};

/** The config object an entry returns: oxlint's own shape, so `defineConfig({ extends: [core()] })` typechecks. */
export type OxlintConfig = OxlintNativeConfig;

/** The `rules` block of a config: oxlint's own map, so a built-in rule's options are checked. */
export type RuleMap = NonNullable<OxlintConfig["rules"]>;

export type JsPlugin = NonNullable<OxlintConfig["jsPlugins"]>[number];
