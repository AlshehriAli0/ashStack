import { defineModule } from "../../../lib/module.js";
import { noOpposingDirVariant } from "./no-opposing-dir-variant.js";
import { preferCn } from "./prefer-cn.js";
import { preferDirVariant } from "./prefer-dir-variant.js";
import { useLogicalClasses } from "./use-logical-classes.js";

export default defineModule({
  meta: { name: "@ashstack/tailwind" },
  url: import.meta.url,
  packages: ["tailwindcss"],
  option: "tailwind",
  docsWhen: "auto-enabled by `react()` when `tailwindcss` is a dependency",
  rules: {
    "no-opposing-dir-variant": noOpposingDirVariant,
    "prefer-cn": preferCn,
    "prefer-dir-variant": preferDirVariant,
    "use-logical-classes": useLogicalClasses,
  },
});
