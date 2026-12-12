# @ashstack/lint

## 0.18.0 (2026-12-12)

### Features

- add one-role-per-file rule ([`58a807b`](https://github.com/AlshehriAli0/ashStack/commit/58a807b))

## 0.17.0 (2026-12-06)

### Features

- add autofixers for 23 rules including no-comments, Drizzle, Tailwind, and Reanimated ([`a2abcf9`](https://github.com/AlshehriAli0/ashStack/commit/a2abcf9))

## 0.16.0 (2026-12-06)

### Features

- add Drizzle 1.0 module and core, Effect, React, and Tailwind rules ([`9e04325`](https://github.com/AlshehriAli0/ashStack/commit/9e04325))

## 0.15.0 (2026-12-02)

### Features

- add Effect TypeScript rules and preset ([`3ff5a05`](https://github.com/AlshehriAli0/ashStack/commit/3ff5a05))

## 0.14.0 (2026-11-26)

### Bug Fixes

- follow a Legend List through local aliases and wrapping calls ([`19fe755`](https://github.com/AlshehriAli0/ashStack/commit/19fe755))

## 0.13.0 (2026-11-25)

### Features

- let a project add import bans without wiping the shipped ones ([`4b70072`](https://github.com/AlshehriAli0/ashStack/commit/4b70072))
- require a GestureHandlerRootView inside a Modal that uses gestures ([`cbf6f28`](https://github.com/AlshehriAli0/ashStack/commit/cbf6f28))
- report inline functions on renderItem row props ([`a8f790a`](https://github.com/AlshehriAli0/ashStack/commit/a8f790a))
- React 19 and compiler rules: lazy, use no memo, Context.Provider, router objects, effect cleanup ([`26b2f0e`](https://github.com/AlshehriAli0/ashStack/commit/26b2f0e))
- reanimated layout animations on plain components, platform shadows, unchecked finished ([`84c44e1`](https://github.com/AlshehriAli0/ashStack/commit/84c44e1))
- legend-state collection reads, dropped observers, and an observer ban ([`499c5ee`](https://github.com/AlshehriAli0/ashStack/commit/499c5ee))
- four more query rules: key coverage, spreads, optimistic updates, signals ([`324f955`](https://github.com/AlshehriAli0/ashStack/commit/324f955))

### Bug Fixes

- combine allowances on the same files and lift names from whole-module bans ([`18982b8`](https://github.com/AlshehriAli0/ashStack/commit/18982b8))
- require the root view around each gesture in a Modal, from any Gesture Handler import ([`ad0ce74`](https://github.com/AlshehriAli0/ashStack/commit/ad0ce74))
- stop counting a returned interval id as effect cleanup; drop the lazy exemption ([`7dc4bd3`](https://github.com/AlshehriAli0/ashStack/commit/7dc4bd3))
- cover withRepeat and withCallback in check-finished; drop shadowColor ([`08cee2d`](https://github.com/AlshehriAli0/ashStack/commit/08cee2d))
- treat useWhen and useWhenReady predicates as tracking contexts ([`591fe49`](https://github.com/AlshehriAli0/ashStack/commit/591fe49))
- tighten the four query rules against false negatives and v5 typing ([`7306745`](https://github.com/AlshehriAli0/ashStack/commit/7306745))

## 0.12.0 (2026-11-25)

### Features

- worklets module ([`92aeb1d`](https://github.com/AlshehriAli0/ashStack/commit/92aeb1d))
- ban the Gesture Handler 2 API on Gesture Handler 3 ([`22d15ae`](https://github.com/AlshehriAli0/ashStack/commit/22d15ae))
- gate a module or ban group on an installed major version ([`c9670b4`](https://github.com/AlshehriAli0/ashStack/commit/c9670b4))
- reject redundant theme and runtime style arguments ([`2c5253b`](https://github.com/AlshehriAli0/ashStack/commit/2c5253b))

### Bug Fixes

- leave worklet-side timers alone and reuse the shared AST helpers ([`45ff603`](https://github.com/AlshehriAli0/ashStack/commit/45ff603))
- name the right Gesture Handler 3 replacements, in fewer bans ([`75675d0`](https://github.com/AlshehriAli0/ashStack/commit/75675d0))

### Performance

- avoid repeated Unistyles argument resolution ([`aae909f`](https://github.com/AlshehriAli0/ashStack/commit/aae909f))

## 0.11.0 (2026-09-30)

### Features

- source the StyleX peer folder from the design-system options ([`080598e`](https://github.com/AlshehriAli0/ashStack/commit/080598e))
- allow sx on peer components in StyleX spread rules ([`c2a9a8c`](https://github.com/AlshehriAli0/ashStack/commit/c2a9a8c))
- exempt peer-override merge from StyleX spread rules ([`5ceebf4`](https://github.com/AlshehriAli0/ashStack/commit/5ceebf4))

## 0.10.4 (2026-09-28)

### Bug Fixes

- suggest safe StyleX prop spreads ([`e985036`](https://github.com/AlshehriAli0/ashStack/commit/e985036))
- spread StyleX props on custom components ([`dfe5fed`](https://github.com/AlshehriAli0/ashStack/commit/dfe5fed))

## 0.10.3 (2026-09-28)

### Bug Fixes

- enforce sx props for passed StyleX styles ([`29e214a`](https://github.com/AlshehriAli0/ashStack/commit/29e214a))
- flag className-only StyleX props ([`211ebfe`](https://github.com/AlshehriAli0/ashStack/commit/211ebfe))

## 0.10.2 (2026-09-27)

### Features

- extend StyleX token checks and enforce sx prop names ([`359fd67`](https://github.com/AlshehriAli0/ashStack/commit/359fd67))

## 0.10.1 (2026-09-24)

### Bug Fixes

- **shared:** push release tags before creating GitHub releases ([`9d6bc30`](https://github.com/AlshehriAli0/ashStack/commit/9d6bc30))
- allow static StyleX styles without lint exceptions ([`02a69f3`](https://github.com/AlshehriAli0/ashStack/commit/02a69f3))

## 0.10.0 (2026-09-24)

### Breaking Changes

- leave no comment standing when the no-comments hatch is closed ([`3e49054`](https://github.com/AlshehriAli0/ashStack/commit/3e49054))
- move the JSX rules into @ashstack/react, and fix design-system exemption ([`ac7701e`](https://github.com/AlshehriAli0/ashStack/commit/ac7701e))

### Features

- add StyleX lint rules ([`113d4b1`](https://github.com/AlshehriAli0/ashStack/commit/113d4b1))
- add core/max-complexity, which scores cognitive not cyclomatic ([`e0b4531`](https://github.com/AlshehriAli0/ashStack/commit/e0b4531))

### Bug Fixes

- disable confusing void expression rule ([`038aa39`](https://github.com/AlshehriAli0/ashStack/commit/038aa39))
- **shared:** publish the tarball check-pack verifies, and share the package roster ([`dc468c1`](https://github.com/AlshehriAli0/ashStack/commit/dc468c1))

## 0.9.1 (2026-09-09)

### Breaking Changes

- leave no comment standing when the no-comments hatch is closed ([`3e49054`](https://github.com/AlshehriAli0/ashStack/commit/3e49054))
- move the JSX rules into @ashstack/react, and fix design-system exemption ([`ac7701e`](https://github.com/AlshehriAli0/ashStack/commit/ac7701e))

### Features

- add core/max-complexity, which scores cognitive not cyclomatic ([`e0b4531`](https://github.com/AlshehriAli0/ashStack/commit/e0b4531))

### Bug Fixes

- **shared:** publish the tarball check-pack verifies, and share the package roster ([`dc468c1`](https://github.com/AlshehriAli0/ashStack/commit/dc468c1))

## 0.9.0 (2026-09-09)

### Breaking Changes

- leave no comment standing when the no-comments hatch is closed ([`3e49054`](https://github.com/AlshehriAli0/ashStack/commit/3e49054))
- move the JSX rules into @ashstack/react, and fix design-system exemption ([`ac7701e`](https://github.com/AlshehriAli0/ashStack/commit/ac7701e))

### Features

- add core/max-complexity, which scores cognitive not cyclomatic ([`e0b4531`](https://github.com/AlshehriAli0/ashStack/commit/e0b4531))

### Bug Fixes

- **shared:** publish the tarball check-pack verifies, and share the package roster ([`dc468c1`](https://github.com/AlshehriAli0/ashStack/commit/dc468c1))

## 0.8.0 (2026-09-06)

### Features

- add core/max-lines, which does not count style tables ([`45405c7`](https://github.com/AlshehriAli0/ashStack/commit/45405c7))

## 0.7.0 (2026-09-03)

### Features

- add unistyles/no-paramless-dynamic-function ([`d2005ec`](https://github.com/AlshehriAli0/ashStack/commit/d2005ec))

## 0.6.0 (2026-09-02)

### Breaking Changes

- assume the React Compiler, with `reactCompiler: false` for when it is off ([`39a0d22`](https://github.com/AlshehriAli0/ashStack/commit/39a0d22))

## 0.5.1 (2026-09-02)

### Bug Fixes

- keep a rule's hover to one line ([`bcf2cbd`](https://github.com/AlshehriAli0/ashStack/commit/bcf2cbd))

## 0.5.0 (2026-09-02)

### Breaking Changes

- vendor the effect rules as `@ashstack/effects` ([`23b2237`](https://github.com/AlshehriAli0/ashStack/commit/23b2237))
- build a config from module metadata, not rule code ([`a259e5e`](https://github.com/AlshehriAli0/ashStack/commit/a259e5e))

### Features

- document every rule and entry on hover ([`99c47f1`](https://github.com/AlshehriAli0/ashStack/commit/99c47f1))

### Bug Fixes

- generate the opt-in rule list instead of retyping it ([`a13f8d6`](https://github.com/AlshehriAli0/ashStack/commit/a13f8d6))
- stop reporting one defect with two rules ([`8471f60`](https://github.com/AlshehriAli0/ashStack/commit/8471f60))

## 0.4.0 (2026-09-02)

### Breaking Changes

- require the entry subpath instead of the package root ([`968838e`](https://github.com/AlshehriAli0/ashStack/commit/968838e))
- make the effect plugin an optional peer ([`625d772`](https://github.com/AlshehriAli0/ashStack/commit/625d772))
- turn no-comments on by default ([`143301e`](https://github.com/AlshehriAli0/ashStack/commit/143301e))

### Features

- port the netzero web rules into three modules ([`788b1f6`](https://github.com/AlshehriAli0/ashStack/commit/788b1f6))
- trade two legend-list rules for the react-perf plugin ([`6bc1bba`](https://github.com/AlshehriAli0/ashStack/commit/6bc1bba))

### Bug Fixes

- **shared:** correct formatting of rule counts in README and update generation script ([`7658a44`](https://github.com/AlshehriAli0/ashStack/commit/7658a44))
- read the options a rule is actually given ([`6d31660`](https://github.com/AlshehriAli0/ashStack/commit/6d31660))
- let no-comments and no-manual-memo run in one project ([`1ba0878`](https://github.com/AlshehriAli0/ashStack/commit/1ba0878))
- stop requiring void on an unhandled promise ([`af175ee`](https://github.com/AlshehriAli0/ashStack/commit/af175ee))

### Performance

- ship declarations only for the exported entries ([`9b0f3fe`](https://github.com/AlshehriAli0/ashStack/commit/9b0f3fe))

## 0.3.1 (2026-09-02)

### Bug Fixes

- **shared:** ensure full history is fetched for accurate changelog generation ([`5a323c5`](https://github.com/AlshehriAli0/ashStack/commit/5a323c5))

## 0.3.0 (2026-09-02)

### Other Changes

- **shared:** build the changelog from the commits, not a typed summary ([`c5c6a0a`](https://github.com/AlshehriAli0/ashStack/commit/c5c6a0a))

## 0.2.0

### Minor Changes

- size decrease

## 0.1.1

### Patch Changes

- update Readme

## 0.1.0

### Minor Changes

- fc9d7f0: Initial release: core/react/react-native oxlint entries with the custom rule modules, and the shared oxfmt config.
