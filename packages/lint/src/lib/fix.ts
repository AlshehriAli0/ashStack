import { bindingOf, unwrapExpr } from "./ast.js";
import type { AstNode, RuleContext } from "./types.js";

export type RuleFixer = Parameters<NonNullable<Parameters<RuleContext["report"]>[0]["fix"]>>[0];
export type RuleFix = ReturnType<RuleFixer["removeRange"]>;

const TOKEN_CHAR_RE = /[A-Za-z0-9_$+\-/]/;
const NEWLINE_RE = /[\r\n]/;
const OPEN_BEFORE = new Set([" ", "(", "["]);
const CLOSE_AFTER = new Set([")", "]", ",", ";"]);
const isHorizontalWs = (ch: string | undefined): boolean => ch === " " || ch === "\t";

export const scanHorizontalBack = (text: string, from: number): number => {
  let idx = from;
  while (idx > 0 && isHorizontalWs(text[idx - 1])) idx -= 1;
  return idx;
};

export const scanHorizontalForward = (text: string, from: number): number => {
  let idx = from;
  while (idx < text.length && isHorizontalWs(text[idx])) idx += 1;
  return idx;
};

export const newlineLengthAt = (text: string, idx: number): number => {
  if (text[idx] === "\n") return 1;
  return text[idx] === "\r" && text[idx + 1] === "\n" ? 2 : 0;
};

const removeStandaloneLine = (text: string, range: [number, number], nlLen: number, fixer: RuleFixer): RuleFix => {
  const [lineStart, lineEnd] = range;
  if (nlLen > 0) return fixer.removeRange([lineStart, lineEnd + nlLen]);
  if (lineStart === 0) return fixer.removeRange([0, lineEnd]);
  const prevNl = lineStart >= 2 && text[lineStart - 2] === "\r" ? lineStart - 2 : lineStart - 1;
  return fixer.removeRange([prevNl, lineEnd]);
};

const removeInlineSpan = (text: string, range: [number, number], onlyWsBefore: boolean, fixer: RuleFixer): RuleFix => {
  const [start, end] = range;
  const before = text[start - 1] ?? "";
  const after = text[end] ?? "";
  if (NEWLINE_RE.test(text.slice(start, end))) return fixer.replaceTextRange([start, end], "\n");
  if (TOKEN_CHAR_RE.test(before) && TOKEN_CHAR_RE.test(after)) return fixer.replaceTextRange([start, end], " ");
  const paddedBraces = before === " " && after === " " && text[start - 2] === "{" && text[end + 1] === "}";
  if (paddedBraces) return fixer.removeRange([start - 1, end + 1]);
  if ((onlyWsBefore || OPEN_BEFORE.has(before)) && after === " ") return fixer.removeRange([start, end + 1]);
  if (before === " " && CLOSE_AFTER.has(after)) return fixer.removeRange([start - 1, end]);
  return fixer.removeRange([start, end]);
};

/** Remove `[start, end]`, cleanly collapsing its standalone line or surrounding horizontal whitespace without merging tokens. */
export const removeSpanFix = (text: string, start: number, end: number, fixer: RuleFixer): RuleFix => {
  const lineStart = scanHorizontalBack(text, start);
  const lineEnd = scanHorizontalForward(text, end);
  const onlyWsBefore = lineStart === 0 || text[lineStart - 1] === "\n";
  const nlLen = newlineLengthAt(text, lineEnd);
  const atLineEnd = nlLen > 0 || lineEnd === text.length;

  if (onlyWsBefore && atLineEnd) return removeStandaloneLine(text, [lineStart, lineEnd], nlLen, fixer);
  if (!onlyWsBefore && atLineEnd) return fixer.removeRange([lineStart, end]);
  return removeInlineSpan(text, [start, end], onlyWsBefore, fixer);
};

export const standaloneLineRange = (text: string, start: number, end: number): [number, number] | null => {
  const lineStart = scanHorizontalBack(text, start);
  const lineEnd = scanHorizontalForward(text, end);
  if (lineStart > 0 && text[lineStart - 1] !== "\n") return null;
  const nlLen = newlineLengthAt(text, lineEnd);
  if (nlLen > 0) return [lineStart, lineEnd + nlLen];
  if (lineEnd !== text.length) return null;
  if (lineStart === 0) return [0, lineEnd];
  const prevNl = lineStart >= 2 && text[lineStart - 2] === "\r" ? lineStart - 2 : lineStart - 1;
  return [prevNl, lineEnd];
};

export interface DeletableSpan {
  start: number;
  end: number;
  skipFix: boolean;
}

/**
 * Resolve per-item fix callbacks for a source-ordered list of deletable spans,
 * merging contiguous standalone lines into a single `removeRange` so a single
 * `oxlint --fix` pass deletes every consecutive comment line cleanly.
 */
export const planSpanDeletions = (
  text: string,
  items: DeletableSpan[]
): (((fixer: RuleFixer) => RuleFix) | undefined)[] => {
  const standalone = items.map(item => (item.skipFix ? null : standaloneLineRange(text, item.start, item.end)));
  const fixes: (((fixer: RuleFixer) => RuleFix) | undefined)[] = Array.from({ length: items.length });

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || item.skipFix) continue;
    const range = standalone[i];
    if (!range) {
      fixes[i] = fixer => removeSpanFix(text, item.start, item.end, fixer);
      continue;
    }
    const [rangeStart] = range;
    let [, rangeEnd] = range;
    let nextIdx = i + 1;
    while (nextIdx < items.length) {
      const nextRange = standalone[nextIdx];
      if (!nextRange || nextRange[0] > rangeEnd) break;
      rangeEnd = Math.max(rangeEnd, nextRange[1]);
      nextIdx += 1;
    }
    const merged: [number, number] = [rangeStart, rangeEnd];
    fixes[i] = fixer => fixer.removeRange(merged);
    i = nextIdx - 1;
  }
  return fixes;
};

/** Remove an object property along with its trailing (or leading) comma and standalone line if applicable. */
export const removePropertyFix = (
  text: string,
  obj: Extract<AstNode, { type: "ObjectExpression" }>,
  prop: AstNode,
  fixer: RuleFixer
): RuleFix => {
  const idx = obj.properties.findIndex(entry => entry === prop);
  const afterProp = scanHorizontalForward(text, prop.end);
  if (text[afterProp] === ",") {
    return removeSpanFix(text, prop.start, afterProp + 1, fixer);
  }
  if (idx > 0) {
    let commaIdx = prop.start;
    while (commaIdx > obj.start && text[commaIdx - 1] !== ",") commaIdx -= 1;
    if (commaIdx > obj.start) return fixer.removeRange([commaIdx - 1, prop.end]);
  }
  return removeSpanFix(text, prop.start, prop.end, fixer);
};

/**
 * Replace an imported function call `oldName(...)` with `newName(...)` from the same module,
 * reusing an existing import of `newName` or appending it to the `ImportDeclaration` if safe.
 */
export const swapSameModuleCallFix = (
  context: RuleContext,
  calleeRaw: AstNode,
  newExportedName: string
): ((fixer: RuleFixer) => RuleFix | RuleFix[] | null) | undefined => {
  const callee = unwrapExpr(calleeRaw);
  if (!callee) return undefined;

  if (callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier") {
    const prop = callee.property;
    return fixer => fixer.replaceText(prop, newExportedName);
  }
  if (callee.type !== "Identifier") return undefined;

  const variable = bindingOf(context, callee);
  const def = variable?.defs[0];
  if (def?.type !== "ImportBinding" || def.node.type !== "ImportSpecifier") return undefined;
  const decl = def.node.parent;
  if (decl.type !== "ImportDeclaration") return undefined;

  for (const spec of decl.specifiers) {
    if (
      spec.type === "ImportSpecifier" &&
      spec.imported.type === "Identifier" &&
      spec.imported.name === newExportedName
    ) {
      const localName = spec.local.name;
      return fixer => fixer.replaceText(callee, localName);
    }
  }

  const scope = context.sourceCode.getScope(decl);
  if (scope.set.has(newExportedName)) return undefined;

  const specNode = def.node;
  const soleUse = (variable?.references.length ?? 0) <= 1;
  return fixer => {
    const importEdit = soleUse
      ? fixer.replaceText(specNode, newExportedName)
      : fixer.insertTextAfter(specNode, `, ${newExportedName}`);
    return [importEdit, fixer.replaceText(callee, newExportedName)];
  };
};
