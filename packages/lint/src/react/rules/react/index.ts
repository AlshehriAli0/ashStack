import { defineModule } from "../../../lib/module.js";
import { componentsTsxOnly } from "./components-tsx-only.js";
import { hoistIntl } from "./hoist-intl.js";
import { noContextProvider } from "./no-context-provider.js";
import { noHooksInComponents } from "./no-hooks-in-components.js";
import { noSvgWithoutTitle } from "./no-svg-without-title.js";
import { noUnguardedRandomUuid } from "./no-unguarded-random-uuid.js";
import { noUnlabeledIconButton } from "./no-unlabeled-icon-button.js";
import { noUseNoMemo } from "./no-use-no-memo.js";
import { oneComponentPerFile } from "./one-component-per-file.js";
import { preferDesignSystem } from "./prefer-design-system.js";
import { requireDestructuredRouter } from "./require-destructured-router.js";
import { requireEffectCleanup } from "./require-effect-cleanup.js";
import { requireLabeledAlert } from "./require-labeled-alert.js";

export default defineModule({
  meta: { name: "@ashstack/react" },
  url: import.meta.url,
  docsWhen: "always on via `react()` and every entry above it",
  rules: {
    "no-unlabeled-icon-button": noUnlabeledIconButton,
    "no-svg-without-title": noSvgWithoutTitle,
    "hoist-intl": hoistIntl,
    "prefer-design-system": preferDesignSystem,
    "components-tsx-only": componentsTsxOnly,
    "no-use-no-memo": noUseNoMemo,
    "no-context-provider": noContextProvider,
    "no-hooks-in-components": noHooksInComponents,
    "no-unguarded-random-uuid": noUnguardedRandomUuid,
    "one-component-per-file": oneComponentPerFile,
    "require-destructured-router": requireDestructuredRouter,
    "require-effect-cleanup": requireEffectCleanup,
    "require-labeled-alert": requireLabeledAlert,
  },
});
