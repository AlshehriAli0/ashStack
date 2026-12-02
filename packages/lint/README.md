# @ashstack/lint

Strict shared [oxlint](https://oxc.rs) config: <!-- rule-counts -->123 rules on plain TypeScript, 226 with React, 294 on React Native, 108 of them custom-built<!-- /rule-counts -->. The base entries are `core()`, `react()` and `react-native()`. Effect projects can also use the combined `effectTs()` preset.

Library-specific rules ship only when you depend on that library, so nothing fires about code you don't have.

The strictness is aimed at agents. One writes more code in an hour than anyone reviews line by line, and the linter is the only thing that reads all of it. Every message names the fix, so an agent can act on it without a second prompt.

## Install

```sh
bun add -d oxlint oxlint-tsgolint @ashstack/lint
```

```ts
// oxlint.config.mts (JSON configs can't resolve npm packages, so TS config only)
import { core } from "@ashstack/lint/core"; // or: /react, /react-native
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [core()],
  rules: { "@ashstack/query/no-inline-keys": "off" }, // your overrides always win
});
```

```sh
oxlint --type-aware --deny-warnings .
```

Keep the `defineConfig` wrapper. It is what types the `rules` block, so a wrong
rule option is a compile error and hovering a rule id shows what it does and
links to its section here. A bare `export default { ... }` gets neither, silently
— `satisfies OxlintConfig` works too if you would rather not wrap.

Type-aware rules need the `oxlint-tsgolint` peer. Node 22.18+.

Import the entry you use. There is no package root to import from, so nothing
loads rule files you have no use for: `@ashstack/lint/core` loads 27 KB where
a root re-export of all three would load 137 KB. `react` and `react-native`
load most of it either way, since they configure most of the rules.

```ts
import { core } from "@ashstack/lint/core";
import { react } from "@ashstack/lint/react";
import { reactNative } from "@ashstack/lint/react-native";
```

Each entry also has a default export, and carries its own options type
(`CoreOptions`, `ReactOptions`, `ReactNativeOptions`).

## Monorepos

A nested config replaces the one above it rather than merging, so each workspace
config extends an entry itself. Its own `plugins` array is unioned with the
entry's, never swapped for it:

```ts
// apps/backend/oxlint.config.mts — a backend that also renders JSX templates
import { core } from "@ashstack/lint/core";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [core()],
  plugins: ["react", "jsx-a11y"],
  rules: { "react/jsx-key": "error" },
});
```

Drop the `extends` and the workspace keeps only the rules it names, with no
diagnostic that the rest are gone.

## What each entry adds

`core()` is a strict eslint / typescript / unicorn / promise / import base plus the `@ashstack/core/` convention rules. `react()` adds react, jsx-a11y, React Compiler and you-might-not-need-an-effect. `react-native()` adds the generic `@ashstack/react-native/` rules: leaked renders, view nesting, iOS-only keyboard events, remote images.

## Library-specific rules, auto-detected

One module per library: one rule namespace, one toggle. A module turns on when its library is in your `package.json`, searched up to the repo root. `@ashstack/gesture-handler` also needs Gesture Handler 3 or later, read from `node_modules` or, before an install, from the declared range.

`@ashstack/effect-ts` · `@ashstack/zod` · `@ashstack/query` · `@ashstack/zustand` · `@ashstack/i18n` · `@ashstack/stylex` · `@ashstack/unistyles` · `@ashstack/legend-list` · `@ashstack/legend-state` · `@ashstack/reanimated` · `@ashstack/turbo-image` · `@ashstack/skia` · `@ashstack/keyboard` · `@ashstack/gesture-handler` · `@ashstack/worklets`

Detection only sets the default. Turn any module on or off yourself, whatever your dependencies say:

```ts
reactNative({ unistyles: false, i18n: true });
```

Import bans follow detection only; disable one by rule name.

## Effect TypeScript

`core()`, `react()` and `reactNative()` automatically enable the [ashStack Effect rules](rules/effect-ts.md) when they detect Effect 3 or later. Use `core({ effectTs: true })` to force the module on or `core({ effectTs: false })` to turn it off. These rules run with stock Oxlint.

For the ashStack rules and the official type-aware Effect rules in one run, use `effectTs()` with `@effect/tsgo`. Install a matched set in the workspace where you run lint. These versions were verified together.

```sh
bun add -d --exact @effect/tsgo@0.74.1 oxlint@1.95.0 oxlint-tsgolint@7.0.2009
```

```ts
import { effectTs } from "@ashstack/lint/effect-ts";
import { defineConfig } from "oxlint";

export default defineConfig({ extends: [effectTs()] });
```

```sh
bun run effect-tsgo oxlint --type-aware .
```

The default uses the upstream strict preset and adds checks for explicit error mapping, concurrency, and Effect-native APIs. Use `effectTs({ preset: "recommended" })` to keep upstream severities. Pass `base: react()` or `base: reactNative()` to keep those rules in the same run. `no-detached-fork` and `no-module-scope-run` are opt-in and can be enabled through the project's `rules` block.

Projects on older Oxlint versions can pair stock Oxlint with the standalone Effect diagnostics. See the [research notes](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/effect-research.md) for commands, source references, and adoption guidance. [Upstream compatibility and presets](https://github.com/Effect-TS/tsgo/blob/main/docs/README.md).

## Adding your own import bans

`reactNative()` ships its import bans as one `no-restricted-imports` setting.
A `no-restricted-imports` entry in your own `rules` block replaces that
setting rather than adding to it, so every shipped ban silently stops. Pass
your bans to the entry instead, and they join the shipped ones:

```ts
reactNative({
  restrictedImports: {
    paths: [{ name: "lodash", message: "Use the standard library." }],
    patterns: [{ group: ["@/legacy/*"], message: "Import from `@/features` instead." }],
    allow: [{ files: ["src/native-host/**"], from: "react-native", importNames: ["Pressable"] }],
  },
});
```

`allow` lifts bans in some files only: the listed names from `from`, or every
ban on `from` when `importNames` is left out. It lifts path bans, not
`patterns`. Each distinct `files` list becomes one `overrides` entry that
replaces the setting for those files, so put every lift for a folder under the
same `files`; where two different globs match one file, the later one wins.

## Opt-in rules

<!-- opt-in -->Off by default, since they need a team decision first: `@ashstack/effect-ts/no-detached-fork`, `@ashstack/effect-ts/no-module-scope-run`, `@ashstack/react/prefer-design-system` and `@ashstack/react/components-tsx-only`.<!-- /opt-in -->

## Rule reference

[RULES.md](https://github.com/AlshehriAli0/ashStack/blob/main/packages/lint/RULES.md) covers every rule, with options and examples. It is generated from the rules and CI-checked.

## License

MIT
