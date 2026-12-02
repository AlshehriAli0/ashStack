import { problem } from "../../../lib/ast.js";
import type { Rule } from "../../../lib/types.js";
import { effectMethod } from "./shared.js";

const RACES = new Set(["raceAll", "raceAllFirst"]);

export const noEmptyRace: Rule = problem("Disallow racing a literal empty array of Effects.", {
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!RACES.has(effectMethod(context, node) ?? "")) return;
        const [entries] = node.arguments;
        if (entries?.type !== "ArrayExpression" || entries.elements.length > 0) return;
        context.report({
          node: entries,
          message: "Supply at least one contender or handle the empty input before racing Effects.",
        });
      },
    };
  },
});
