import core from "../packages/lint/dist/core/rules/core/index.js";
import { moduleTests } from "./harness.js";

const hatchOfBodyLength = (length: number): string => `// what: ${"x".repeat(length - 6)}`;

/** `count` lines that each count, for the cases that exercise `max-lines` at its own default. */
const linesOfCode = (count: number): string =>
  `${Array.from({ length: count }, (_, index) => `export const value${index} = ${index};`).join("\n")}\n`;

/** `count` flat guards, a point each, for the cases that exercise `max-complexity` at its own default. */
const guards = (count: number): string =>
  `export const pick = (value: number) => {
${Array.from({ length: count }, (_, index) => `  if (value === ${index}) return ${index};`).join("\n")}
  return -1;
};
`;

moduleTests(core, {
  "no-comments": {
    valid: [
      {
        name: "a file with no comments at all",
        code: `import { useState } from "react";

export const Counter = () => {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>{count}</button>;
};
`,
      },
      {
        name: "typescript directive comment",
        code: `// @ts-expect-error the upstream types are wrong
export const value: string = 1 as unknown as string;
`,
      },
      {
        name: "block directive after the leading asterisks are stripped",
        code: `/** @type {import("oxlint").Config} */
export const config = {};
`,
      },
      {
        name: "oxlint directive comment",
        code: `// oxlint-disable-next-line typescript/no-explicit-any
export const parse = (input: any) => input;
`,
      },
      {
        name: "coverage directive comment",
        code: `/* istanbul ignore next */
export const unreachable = () => {
  throw new Error("unreachable");
};
`,
      },
      {
        name: "hashbang is not a comment this rule judges",
        code: `#!/usr/bin/env bun
export const main = () => 0;
`,
      },
      {
        name: "what: fact of exactly the minimum length",
        code: `// what: iOS 17 bug
export const inset = 1;
`,
      },
      {
        name: "what: body of exactly the maximum length",
        code: `${hatchOfBodyLength(120)}
export const inset = 1;
`,
      },
      {
        name: "what: matches case-insensitively",
        code: `// WHAT: Android 14 rejects a zero-length payload here
export const payload = [0];
`,
      },
      {
        name: "what: tolerates extra space after the colon",
        code: `// what:    Android 14 rejects a zero-length payload here
export const payload = [0];
`,
      },
      {
        name: "two separated hatches sit exactly on the default budget",
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];

// what: the vendor SDK caps the retry window at 30 seconds
export const retryWindowMs = 30_000;
`,
      },
      {
        name: "three hatches under a raised budget",
        options: { budget: 3 },
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];

// what: the vendor SDK caps the retry window at 30 seconds
export const retryWindowMs = 30_000;

// what: iOS 17 reports a stale safe-area inset for one frame
export const insetFrames = 1;
`,
      },
      {
        name: "a why: marker survives on its own",
        code: `// why: rendered per list row, so the compiler cannot hoist it
export const Row = 1;
`,
      },
      {
        name: "four why: markers ignore the budget the hatches obey",
        code: `// why: rendered per list row, so the compiler cannot hoist it
export const A = 1;

// why: rendered per list row, so the compiler cannot hoist it
export const B = 2;

// why: rendered per list row, so the compiler cannot hoist it
export const C = 3;

// why: rendered per list row, so the compiler cannot hoist it
export const D = 4;
`,
      },
      {
        name: "why: markers alongside hatches spending the whole budget",
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];

// what: the vendor SDK caps the retry window at 30 seconds
export const retryWindowMs = 30_000;

// why: rendered per list row, so the compiler cannot hoist it
export const A = 1;

// why: rendered per list row, so the compiler cannot hoist it
export const B = 2;
`,
      },
      {
        name: "escapeHatch false still keeps tooling directives",
        options: { escapeHatch: false },
        code: `// oxlint-disable-next-line typescript/no-explicit-any
export const parse = (input: any) => input;
`,
      },
      {
        name: "a why: marker outlives a budget of zero",
        options: { budget: 0 },
        code: `// why: rendered per list row, so the compiler cannot hoist it
export const Row = 1;
`,
      },
      {
        name: "WHY: is matched case-insensitively like what:",
        code: `// WHY: rendered per list row, so the compiler cannot hoist it
export const Row = 1;
`,
      },
      {
        name: "budget of zero with no hatches at all",
        options: { budget: 0 },
        code: `export const retryWindowMs = 30_000;
`,
      },
      {
        name: "empty options object behaves like the defaults",
        options: {},
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];
`,
      },
      {
        name: "escapeHatch true explicitly keeps the hatch open",
        options: { escapeHatch: true },
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];
`,
      },
      {
        name: "jsdoc allow keeps blocks attached to value declarations",
        options: { jsdoc: "allow" },
        code: `/** The client every request goes through. */
import { client } from "./client";

/** Formats a price for display. */
export const formatPrice = (value: number) => String(value);

/** How long a retry waits. */
const retryWindowMs = 30_000;

/** Renders nothing. */
export default function Empty() {
  return null;
}

/** The exported client. */
export { client as apiClient };
`,
      },
      {
        name: "jsdoc allow keeps blocks attached to type declarations",
        options: { jsdoc: "allow" },
        code: `/** Props for the price row. */
export interface PriceProps {
  /** The amount in minor units. */
  amount: number;
  /** Formats the amount. */
  format(): string;
}

/** A theme name. */
export type Theme = "light" | "dark";

/** Request lifecycle. */
export enum Status {
  /** Nothing has started. */
  Idle,
}

/** Ambient helper. */
declare function ambient(): void;

/** Ambient module. */
declare module "untyped-package";
`,
      },
      {
        name: "jsdoc allow keeps blocks attached to class members and object properties",
        options: { jsdoc: "allow" },
        code: `/** A cache of formatters. */
export class FormatterCache {
  /** The backing map. */
  private entries = new Map<string, string>();

  /** Reads one entry. */
  get(locale: string) {
    return this.entries.get(locale);
  }
}

export const handlers = {
  /** Called once the request settles. */
  onSettled: () => undefined,
};
`,
      },
    ],
    invalid: [
      {
        name: "a line comment explaining the code",
        code: `export const total = (items: number[]) => {
  // add up every line item
  return items.reduce((sum, item) => sum + item, 0);
};
`,
        errors: [{ message: "Make the code say this, then delete the line", line: 2, column: 3 }],
      },
      {
        name: "the default message offers the open hatch",
        code: `// keeps the tests honest
export const flag = true;
`,
        errors: [{ message: "still owes the refactor", line: 1, column: 1 }],
      },
      {
        name: "a plain block comment",
        code: `/* the vendor ships this as a string */
export const version = "1.0.0";
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "a trailing comment reports at its own column",
        code: `export const retryWindowMs = 30_000; // thirty seconds
`,
        errors: [{ message: "Make the code say this", line: 1, column: 38 }],
      },
      {
        name: "an empty comment is still prose",
        code: `//
export const flag = true;
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "a jsdoc block reports like prose when jsdoc is not allowed",
        code: `/** Formats a price for display. */
export const formatPrice = (value: number) => String(value);
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "jsdoc report is the explicit form of the default",
        options: { jsdoc: "report" },
        code: `/** Formats a price for display. */
export const formatPrice = (value: number) => String(value);
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "jsdoc allow still reports a block floating above a statement",
        options: { jsdoc: "allow" },
        code: `/** Warms the cache. */
warmCache();

export const ready = true;
`,
        errors: [{ message: "Attach this block to the declaration it documents", line: 1, column: 1 }],
      },
      {
        name: "jsdoc allow still reports a block with nothing after it",
        options: { jsdoc: "allow" },
        code: `export const ready = true;

/** Everything above is the public surface. */
`,
        errors: [{ message: "Rename and Extract Function until the code reads without it", line: 3, column: 1 }],
      },
      {
        name: "jsdoc allow reports a block separated from its declaration by another comment",
        options: { jsdoc: "allow" },
        code: `/** Formats a price for display. */
// still deciding on the currency
export const formatPrice = (value: number) => String(value);
`,
        errors: [
          { message: "Attach this block to the declaration it documents", line: 1, column: 1 },
          { message: "Make the code say this", line: 2, column: 1 },
        ],
      },
      {
        name: "jsdoc allow does not cover non-jsdoc blocks or line comments",
        options: { jsdoc: "allow" },
        code: `/* the vendor ships this as a string */
export const version = "1.0.0";
// and this one is major only
export const major = 1;
`,
        errors: [
          { message: "Make the code say this", line: 1, column: 1 },
          { message: "Make the code say this", line: 3, column: 1 },
        ],
      },
      {
        name: "what: with no fact after the colon is prose",
        code: `// what:
export const flag = true;
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "what without a colon is prose",
        code: `// what the vendor does with an empty payload
export const payload = [0];
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "what: not at the start of the comment is prose",
        code: `// note what: the vendor caps the retry window
export const retryWindowMs = 30_000;
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "a near-miss directive prefix is prose",
        code: `// disable-eslint for the line below
export const flag = true;
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "what: fact one character under the minimum",
        code: `// what: iOS17 bug
export const inset = 1;
`,
        errors: [{ message: "Write the fact after `what:` (at least 10 characters)", line: 1, column: 1 }],
      },
      {
        name: "what: body one character over the maximum",
        code: `${hatchOfBodyLength(121)}
export const inset = 1;
`,
        errors: [{ message: "Trim this `what:` line under 120 characters", line: 1, column: 1 }],
      },
      {
        name: "a what: fact in a block comment",
        code: `/* what: Android 14 rejects a zero-length payload here */
export const payload = [0];
`,
        errors: [{ message: "Rewrite this as a single `// what: <fact>` line comment", line: 1, column: 1 }],
      },
      {
        name: "a what: fact in a jsdoc block is still the wrong shape when jsdoc is allowed",
        options: { jsdoc: "allow" },
        code: `/**
 * what: Android 14 rejects a zero-length payload here
 */
export const payload = [0];
`,
        errors: [{ message: "Rewrite this as a single `// what: <fact>` line comment", line: 1, column: 1 }],
      },
      {
        name: "two stacked hatches report only the second",
        code: `// what: Android 14 rejects a zero-length payload here
// what: the vendor SDK caps the retry window at 30 seconds
export const payload = [0];
`,
        errors: [{ message: "Keep one `what:` line here", line: 2, column: 1 }],
      },
      {
        name: "a hatch stacked under a trailing hatch counts as stacked",
        code: `export const payload = [0]; // what: Android 14 rejects a zero-length payload
// what: the vendor SDK caps the retry window at 30 seconds
export const retryWindowMs = 30_000;
`,
        errors: [{ message: "Keep one `what:` line here", line: 2, column: 1 }],
      },
      {
        name: "three stacked hatches report twice for stacking and once for the budget",
        code: `// what: Android 14 rejects a zero-length payload here
// what: the vendor SDK caps the retry window at 30 seconds
// what: iOS 17 reports a stale safe-area inset for one frame
export const payload = [0];
`,
        errors: [
          { message: "Keep one `what:` line here", line: 2, column: 1 },
          { message: "Keep one `what:` line here", line: 3, column: 1 },
          { message: "at most 2 remain (it has 3)", line: 3, column: 1 },
        ],
      },
      {
        name: "three separated hatches report once on the third",
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];

// what: the vendor SDK caps the retry window at 30 seconds
export const retryWindowMs = 30_000;

// what: iOS 17 reports a stale safe-area inset for one frame
export const insetFrames = 1;
`,
        errors: [{ message: "at most 2 remain (it has 3)", line: 7, column: 1 }],
      },
      {
        name: "four separated hatches still report once, on the third",
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];

// what: the vendor SDK caps the retry window at 30 seconds
export const retryWindowMs = 30_000;

// what: iOS 17 reports a stale safe-area inset for one frame
export const insetFrames = 1;

// what: the emulator reports a device pixel ratio of zero on boot
export const bootPixelRatio = 0;
`,
        errors: [{ message: "at most 2 remain (it has 4)", line: 7, column: 1 }],
      },
      {
        name: "a malformed hatch never counts against the budget",
        code: `// what: short
export const payload = [0];

// what: Android 14 rejects a zero-length payload here
export const retryWindowMs = 30_000;

// what: iOS 17 reports a stale safe-area inset for one frame
export const insetFrames = 1;
`,
        errors: [{ message: "Write the fact after `what:`", line: 1, column: 1 }],
      },
      {
        name: "budget zero rejects the very first hatch",
        options: { budget: 0 },
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];
`,
        errors: [{ message: "at most 0 remain (it has 1)", line: 1, column: 1 }],
      },
      {
        name: "budget one rejects the second hatch",
        options: { budget: 1 },
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];

// what: the vendor SDK caps the retry window at 30 seconds
export const retryWindowMs = 30_000;
`,
        errors: [{ message: "at most 1 remain (it has 2)", line: 4, column: 1 }],
      },
      {
        name: "a why: marker is held to the same one-line shape as a hatch",
        code: `// why: short
export const Row = 1;
`,
        errors: [{ message: "Write the fact after" }],
      },
      {
        name: "a block why: marker must become a line comment",
        code: `/* why: rendered per list row, so the compiler cannot hoist it */
export const Row = 1;
`,
        errors: [{ message: "Rewrite this as a single `// what: <fact>` line comment" }],
      },
      {
        name: "a why: marker stacked on a hatch still reports the stack",
        code: `// what: iOS 17 reports a stale safe-area inset for one frame
// why: rendered per list row, so the compiler cannot hoist it
export const Row = 1;
`,
        errors: [{ message: "Keep one `what:` line here" }],
      },
      {
        name: "whying is prose, not a marker",
        code: `// whying about this later
export const Row = 1;
`,
        errors: 1,
      },
      {
        name: "escapeHatch false reports a well-shaped hatch with the closed message",
        options: { escapeHatch: false },
        code: `// what: Android 14 rejects a zero-length payload here
export const payload = [0];
`,
        errors: [{ message: "nothing but a tooling directive survives", line: 1, column: 1 }],
      },
      {
        name: "escapeHatch false skips the shape check instead of reporting twice",
        options: { escapeHatch: false },
        code: `/* what: short */
export const payload = [0];
`,
        errors: [{ message: "comment hatch closed", line: 1, column: 1 }],
      },
      {
        name: "escapeHatch false outranks jsdoc allow and reports the attached block too",
        options: { escapeHatch: false, jsdoc: "allow", budget: 0 },
        code: `/** Formats a price for display. */
export const formatPrice = (value: number) => String(value);

// what: Android 14 rejects a zero-length payload here
export const payload = [0];
`,
        errors: [
          { message: "comment hatch closed", line: 1, column: 1 },
          { message: "comment hatch closed", line: 4, column: 1 },
        ],
      },
      {
        name: "escapeHatch false reports a why: marker with everything else",
        options: { escapeHatch: false },
        code: `// why: rendered per list row, so the compiler cannot hoist it
export const Row = 1;
`,
        errors: [{ message: "comment hatch closed", line: 1, column: 1 }],
      },
      {
        name: "directives and a valid hatch are skipped while prose is counted",
        code: `// oxlint-disable-next-line typescript/no-explicit-any
export const parse = (input: any) => input;

// what: Android 14 rejects a zero-length payload here
export const payload = [0];

// the reducer runs twice in strict mode
export const strict = true;
`,
        errors: [{ message: "Make the code say this", line: 7, column: 1 }],
      },
      {
        name: "a comment that merely contains a directive is prose",
        code: `// remember to add eslint-disable here once the codemod lands
export const flag = true;
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "jsdoc allow does not cover a block that merely contains an asterisk",
        options: { jsdoc: "allow" },
        code: `/* the width times the scale * 2 */
export const width = 4;
`,
        errors: [{ message: "Make the code say this", line: 1, column: 1 }],
      },
      {
        name: "a comment after a hashbang is still reviewed",
        code: `#!/usr/bin/env bun
// the entry point boots the server
export const main = () => 0;
`,
        errors: [{ message: "Make the code say this", line: 2, column: 1 }],
      },
      {
        name: "prose before a pair of hatches does not stop the hatches being collected",
        code: `// the client is a singleton
import { client } from "./client";

// what: Android 14 rejects a zero-length payload here
// what: the vendor SDK caps the retry window at 30 seconds
export const payload = client.send([0]);
`,
        errors: [
          { message: "Make the code say this", line: 1, column: 1 },
          { message: "Keep one `what:` line here", line: 5, column: 1 },
        ],
      },
      {
        name: "three prose comments report at three positions",
        code: `// the client is a singleton
import { client } from "./client";

export const send = () => {
  /* retry once */
  return client.send(); // fire and forget
};
`,
        errors: [
          { message: "Make the code say this", line: 1, column: 1 },
          { message: "Make the code say this", line: 5, column: 3 },
          { message: "Make the code say this", line: 6, column: 25 },
        ],
      },
    ],
  },

  "no-naming-convention": {
    valid: [
      {
        name: "the ordinary casings a component file uses",
        code: `const MAX_RETRIES = 3;

export const PriceRow = ({ amount }: { amount: number }) => {
  const formattedAmount = String(amount);
  return <span data-retries={MAX_RETRIES}>{formattedAmount}</span>;
};
`,
      },
      {
        name: "a single underscore is a placeholder",
        code: "const _ = require('side-effect');\nexport const ready = true;\n",
      },
      { name: "several underscores are still a placeholder", code: "const ___ = 1;\nexport const ready = true;\n" },
      { name: "a leading underscore is stripped before the format check", code: "export const _Internal = 1;\n" },
      { name: "a trailing underscore is stripped before the format check", code: "export const value_ = 1;\n" },
      { name: "a trailing dollar marks an observable", code: "export const count$ = 1;\n" },
      { name: "a leading dollar is stripped", code: "export const $element = 1;\n" },
      {
        name: "shorthand destructuring is left to the object it came from",
        code: `export const read = (props: Record<string, unknown>) => {
  const { user_name, is_active } = props;
  return [user_name, is_active];
};
`,
      },
      {
        name: "shorthand destructuring with a default is also left alone",
        code: `export const read = (props: Record<string, unknown>) => {
  const { user_name = "anon" } = props;
  return user_name;
};
`,
      },
      {
        name: "a destructured property key is not checked as an object property",
        code: `export const read = (props: Record<string, unknown>) => {
  const { Foo_Bar: label } = props;
  return label;
};
`,
      },
      {
        name: "function parameters are out of scope",
        code: `export function formatPrice(user_name: string, { is_active }: { is_active: boolean }) {
  return [user_name, is_active];
}
`,
      },
      {
        name: "a snake_case function declaration is out of scope",
        code: `export function format_price(value: number) {
  return String(value);
}
`,
      },
      {
        name: "class members are out of scope",
        code: `export class Store {
  cached_value = 1;

  read_all() {
    return this.cached_value;
  }
}
`,
      },
      {
        name: "object properties may be snake_case",
        code: "export const theme = { font_size: 14, line_height: 20 };\n",
      },
      { name: "object properties may be CONSTANT_CASE", code: "export const map = { MAX_RETRIES: 3 };\n" },
      { name: "object properties may be PascalCase", code: "export const registry = { PriceRow: 1 };\n" },
      {
        name: "numeric object keys are allowed",
        code: "export const breakpoints = { 0: 'sm', 768: 'md', 2.5: 'x' };\n",
      },
      {
        name: "library property names are spelled out exactly",
        code: `export const config = {
  enableFullScreenImage_legacy: true,
  experimental_backgroundImage: "none",
  unstable_conditionNames: [],
};
`,
      },
      {
        name: "the library variable name is spelled out exactly",
        code: "export const unstable_settings = { initialRouteName: 'index' };\n",
      },
      {
        name: "the library variable name needs no exemption as an object property",
        code: "export const routes = { unstable_settings: {} };\n",
      },
      {
        name: "a non-identifier string key is not checked",
        code: `export const attributes = { "data-testid": "row", "aria-label": "row" };
`,
      },
      {
        name: "computed object keys are skipped",
        code: "export const build = (Bad_Key: string) => ({ [Bad_Key]: 1 });\n",
      },
      {
        name: "computed type members are skipped",
        code: `export interface Registry {
  ["Bad_Key"]: string;
}
`,
      },
      {
        name: "computed method signatures are skipped",
        code: `export interface Registry {
  ["Do_Thing"](): void;
}
`,
      },
      {
        name: "a member reached through a symbol is not a name at all",
        code: `export interface Iterable2 {
  [Symbol.iterator](): Iterator<number>;
}
`,
      },
      {
        name: "type members may be snake_case or PascalCase",
        code: `export type Theme = {
  spacing_md: number;
  FontScale: number;
  MAX_WIDTH: number;
  lineHeight: number;
};
`,
      },
      {
        name: "enum members may be PascalCase or CONSTANT_CASE",
        code: `export enum Status {
  Idle,
  IN_PROGRESS,
}
`,
      },
      {
        name: "an enum member spelled as a non-identifier string is not checked",
        code: `export enum Header {
  "content-type" = 1,
}
`,
      },
      { name: "a bigint object key is not checked", code: "export const sizes = { 1n: 'one' };\n" },
      {
        name: "an array hole is skipped",
        code: "export const pick = (rows: string[]) => {\n  const [, second] = rows;\n  return second;\n};\n",
      },
      { name: "a capital with digits passes PascalCase", code: "export const A1 = 1;\n" },
      { name: "an all-capitals pair passes CONSTANT_CASE", code: "export const AB = 1;\n" },
      {
        name: "every casing admits digits anywhere in the name",
        code: `export const heading2Size = 14;

export const H2_MAX_WIDTH = 320;

export const MAX_H2_WIDTH = 320;

export const Heading2 = () => null;
`,
      },
      {
        name: "snake_case admits digits in either segment",
        code: "export const spacing = { level2_size: 8, level_2: 8 };\n",
      },
    ],
    invalid: [
      {
        name: "a snake_case variable",
        code: `export const font_size = 14;
`,
        errors: [
          { message: "Rename this variable `font_size` to camelCase, CONSTANT_CASE, PascalCase.", line: 1, column: 14 },
        ],
      },
      {
        name: "a variable mixing PascalCase with an underscore",
        code: `export const Price_Row = 1;
`,
        errors: [{ message: "Rename this variable `Price_Row`", line: 1, column: 14 }],
      },
      {
        name: "a variable whose affixes are not a leading underscore or a trailing dollar",
        code: `export const value$$ = 1;
`,
        errors: [
          {
            message: "Rename this variable `value$$` to a plain camelCase/CONSTANT_CASE/PascalCase identifier",
            line: 1,
            column: 14,
          },
        ],
      },
      {
        name: "a variable that is only a dollar sign",
        code: `export const $ = 1;
`,
        errors: [{ message: "to a plain camelCase/CONSTANT_CASE/PascalCase identifier", line: 1, column: 14 }],
      },
      {
        name: "the library property name is not a library variable name",
        code: `export const experimental_backgroundImage = "none";
`,
        errors: [{ message: "Rename this variable `experimental_backgroundImage`", line: 1, column: 14 }],
      },
      {
        name: "a renamed destructuring target",
        code: `export const read = (props: Record<string, unknown>) => {
  const { name: user_name } = props;
  return user_name;
};
`,
        errors: [{ message: "Rename this variable `user_name`", line: 2, column: 17 }],
      },
      {
        name: "a renamed destructuring target with a default",
        code: `export const read = (props: Record<string, unknown>) => {
  const { name: user_name = "anon" } = props;
  return user_name;
};
`,
        errors: [{ message: "Rename this variable `user_name`", line: 2, column: 17 }],
      },
      {
        name: "an object rest element",
        code: `export const read = (props: Record<string, unknown>) => {
  const { id, ...other_props } = props;
  return [id, other_props];
};
`,
        errors: [{ message: "Rename this variable `other_props`", line: 2, column: 18 }],
      },
      {
        name: "an array rest element",
        code: `export const read = (rows: string[]) => {
  const [first, ...remaining_rows] = rows;
  return [first, remaining_rows];
};
`,
        errors: [{ message: "Rename this variable `remaining_rows`", line: 2, column: 20 }],
      },
      {
        name: "an array hole before an offending element",
        code: `export const read = (rows: string[]) => {
  const [, second_row] = rows;
  return second_row;
};
`,
        errors: [{ message: "Rename this variable `second_row`", line: 2, column: 12 }],
      },
      {
        name: "every element of an array pattern is checked",
        code: `export const read = (rows: string[]) => {
  const [first_row, second_row] = rows;
  return [first_row, second_row];
};
`,
        errors: [
          { message: "Rename this variable `first_row`", line: 2, column: 10 },
          { message: "Rename this variable `second_row`", line: 2, column: 21 },
        ],
      },
      {
        name: "an array pattern element with a default",
        code: `export const read = (rows: string[]) => {
  const [first_row = "none"] = rows;
  return first_row;
};
`,
        errors: [{ message: "Rename this variable `first_row`", line: 2, column: 10 }],
      },
      {
        name: "a nested destructuring target",
        code: `export const read = (props: { user: { name: string } }) => {
  const {
    user: { name: user_name },
  } = props;
  return user_name;
};
`,
        errors: [{ message: "Rename this variable `user_name`", line: 3, column: 19 }],
      },
      {
        name: "an object pattern inside an array pattern",
        code: `export const read = (rows: { id: string }[]) => {
  const [{ id: row_id }] = rows;
  return row_id;
};
`,
        errors: [{ message: "Rename this variable `row_id`", line: 2, column: 16 }],
      },
      {
        name: "an object property mixing PascalCase with an underscore",
        code: `export const registry = { Price_Row: 1 };
`,
        errors: [
          {
            message: "Rename this object property `Price_Row` to camelCase, snake_case, CONSTANT_CASE, PascalCase.",
            line: 1,
            column: 27,
          },
        ],
      },
      {
        name: "an object property with an inner dollar sign",
        code: `export const registry = { price$row: 1 };
`,
        errors: [{ message: "Rename this object property `price$row` to a plain", line: 1, column: 27 }],
      },
      {
        name: "an object property that is only an underscore",
        code: `export const registry = { _: 1 };
`,
        errors: [{ message: "Rename this object property `_` to a plain", line: 1, column: 27 }],
      },
      {
        name: "a quoted key that is a valid identifier is checked",
        code: `export const registry = { "Price_Row": 1 };
`,
        errors: [{ message: "Rename this object property `Price_Row`", line: 1, column: 27 }],
      },
      {
        name: "an object method name",
        code: `export const handlers = {
  On_Settled() {
    return undefined;
  },
};
`,
        errors: [{ message: "Rename this object property `On_Settled`", line: 2, column: 3 }],
      },
      {
        name: "a near-miss of the library variable name",
        code: `export const unstable_setting = {};
`,
        errors: [{ message: "Rename this variable `unstable_setting`", line: 1, column: 14 }],
      },
      {
        name: "a near-miss of a library property name",
        code: `export const config = { experimental_backgroundColor: "none" };
`,
        errors: [{ message: "Rename this object property `experimental_backgroundColor`", line: 1, column: 25 }],
      },
      {
        name: "library property names are not allowed on type members",
        code: `export interface ImageProps {
  experimental_backgroundImage: string;
}
`,
        errors: [
          {
            message:
              "Rename this type member `experimental_backgroundImage` to camelCase, snake_case, CONSTANT_CASE, PascalCase.",
            line: 2,
            column: 3,
          },
        ],
      },
      {
        name: "a numeric type member is not a numeric object key",
        code: `export interface Breakpoints {
  768: string;
}
`,
        errors: [{ message: "Rename this type member `768` to a plain", line: 2, column: 3 }],
      },
      {
        name: "a type alias member",
        code: `export type Theme = {
  Font_Scale: number;
};
`,
        errors: [{ message: "Rename this type member `Font_Scale`", line: 2, column: 3 }],
      },
      {
        name: "a method signature",
        code: `export interface Api {
  Fetch_All(): Promise<void>;
}
`,
        errors: [{ message: "Rename this type member `Fetch_All`", line: 2, column: 3 }],
      },
      {
        name: "a camelCase enum member",
        code: `export enum Status {
  inProgress,
}
`,
        errors: [{ message: "Rename this enum member `inProgress` to CONSTANT_CASE, PascalCase.", line: 2, column: 3 }],
      },
      {
        name: "enum members may not be snake_case even though object properties may",
        code: `export enum Status {
  in_progress,
}
`,
        errors: [{ message: "Rename this enum member `in_progress`", line: 2, column: 3 }],
      },
      {
        name: "an enum member gets no affix stripping",
        code: `export enum Status {
  _Idle,
}
`,
        errors: [{ message: "Rename this enum member `_Idle` to CONSTANT_CASE, PascalCase.", line: 2, column: 3 }],
      },
      {
        name: "a non-ascii identifier key",
        code: `export const labels = { "café": 1 };
`,
        errors: [{ message: "Rename this object property `café` to a plain", line: 1, column: 25 }],
      },
      {
        name: "one file, one report per offending name",
        code: `export const font_size = 14;

export const theme = { Line_Height: 20 };

export interface Tokens {
  Font_Scale: number;
}
`,
        errors: [
          { message: "Rename this variable `font_size`", line: 1, column: 14 },
          { message: "Rename this object property `Line_Height`", line: 3, column: 24 },
          { message: "Rename this type member `Font_Scale`", line: 6, column: 3 },
        ],
      },
    ],
  },

  "no-packed-condition": {
    valid: [
      {
        name: "a condition split into named booleans",
        code: `export const label = (value?: number, displayed?: number, revealed?: boolean) => {
  const hasValue = value !== undefined;
  const changed = displayed !== value;
  const readable = revealed === true || displayed === undefined;
  if (hasValue && changed && readable) return "show";
  return "hide";
};
`,
      },
      {
        name: "three comparisons joined by and sit on the limit",
        code: `export const pick = (a: number, b: number, c: number) => {
  if (a === 1 && b === 2 && c === 3) return a;
  return 0;
};
`,
      },
      {
        name: "a call reads as one term however long its arguments",
        code: `export const ready = (a: boolean, b: boolean) =>
  a && b && matches(one === two, three === four, five === six);
`,
      },
      {
        name: "no boolean operator, no gate",
        code: `export const same = (a: number, b: number) => {
  if (a === b) return true;
  return false;
};
`,
      },
      {
        name: "a packed condition under a raised max",
        options: 8,
        code: `export const label = (value?: number, displayed?: number, revealed?: boolean) => {
  if (value !== undefined && displayed !== value && (revealed === true || displayed === undefined)) return "show";
  return "hide";
};
`,
      },
      {
        name: "terms spread across separate statements",
        code: `export const label = (a?: number, b?: number) => {
  if (a === undefined || b === undefined) return "none";
  if (a > b && a - b > 2) return "far";
  return "near";
};
`,
      },
    ],
    invalid: [
      {
        name: "the agent-written condition this rule exists for",
        code: `export const label = (value?: number, displayed?: number, revealed?: boolean) => {
  if (value !== undefined && displayed !== value && (revealed === true || displayed === undefined)) return "show";
  return "hide";
};
`,
        errors: [{ message: "packs 7 operators, past the 5", line: 2, column: 7 }],
      },
      {
        name: "a ternary test",
        code: `export const label = (a: number, b: number, c: boolean) =>
  a === b && b > 0 && (c || a !== 0) ? "yes" : "no";
`,
        errors: [{ message: "packs 6 operators", line: 2 }],
      },
      {
        name: "a while test",
        code: `export const drain = (a: number, b: number, c: boolean) => {
  while (a === b && b > 0 && (c || a !== 0)) return a;
  return b;
};
`,
        errors: 1,
      },
      {
        name: "a for test",
        code: `export const scan = (limit: number, stop: boolean, other: number) => {
  for (let i = 0; i < limit && !stop && (other > 1 || other === -1); i += 1) return i;
  return -1;
};
`,
        errors: 1,
      },
      {
        name: "a lowered max catches two terms",
        options: 1,
        code: `export const pick = (a: boolean, count: number) => {
  if (a && count > 0) return count;
  return 0;
};
`,
        errors: [{ message: "past the 1 a reader takes in" }],
      },
      {
        name: "negated groups count what they wrap",
        code: `export const label = (a: number, b: number, c: number, d: number) => {
  if (!(a === b && c === d) && !(a === d) && !(b === c)) return "hit";
  return "miss";
};
`,
        errors: 1,
      },
      {
        name: "a nested ternary inside the test counts too",
        code: `export const label = (a: number, b: number, c: boolean, d: boolean) => {
  if ((c ? a : b) === 0 && (d ? a : b) === 1 && a !== b) return "hit";
  return "miss";
};
`,
        errors: 1,
      },
    ],
  },
  "max-lines": {
    valid: [
      {
        name: "a file under the cap",
        options: 2,
        code: `export const a = 1;
export const b = 2;
`,
      },
      {
        name: "a unistyles theme table past the cap on its own",
        options: 3,
        code: `export const gap = 8;

const styles = StyleSheet.create(theme => ({
  box: { padding: theme.gap },
  row: { flexDirection: "row" },
  col: { flexDirection: "column" },
}));
`,
      },
      {
        name: "a stylex table past the cap on its own",
        options: 3,
        code: `export const gap = 8;

const styles = stylex.create({
  box: { padding: 8 },
  row: { flexDirection: "row" },
  col: { flexDirection: "column" },
});
`,
      },
      {
        name: "blank lines and comments do not count",
        options: 2,
        code: `// a leading note
export const a = 1;

/* a block
   spanning lines */
export const b = 2;
`,
      },
      {
        name: "a table built by something that is not a stylesheet still counts",
        options: 6,
        code: `const routes = Router.create({
  home: "/",
  about: "/about",
  settings: "/settings",
  profile: "/profile",
});
`,
      },
      {
        name: "a stylesheet reached across a line break before create",
        options: 3,
        code: `export const gap = 8;

const styles = StyleSheet
  .create({
    box: { padding: 8 },
    row: { padding: 4 },
  });
`,
      },
      {
        name: "a stylesheet declared inside the component it styles",
        options: 5,
        code: `export const Row = () => {
  const styles = StyleSheet.create({
    box: { padding: 8 },
    row: { padding: 4 },
  });
  return null;
};
`,
      },
      {
        name: "a stylesheet handed straight to another call",
        options: 2,
        code: `export const useRowStyles = () => useStyles(StyleSheet.create({
  box: { padding: 8 },
  row: { padding: 4 },
}));
`,
      },
      {
        name: "several stylesheets in one file",
        options: 5,
        code: `const row = StyleSheet.create({
  box: { padding: 8 },
  gap: { padding: 4 },
});

const column = stylex.create({
  box: { padding: 8 },
  gap: { padding: 4 },
});
`,
      },
      {
        name: "a file exactly at the cap",
        options: 3,
        code: `export const a = 1;
export const b = 2;
export const c = 3;
`,
      },
      {
        name: "a file at the default cap",
        code: linesOfCode(300),
      },
    ],
    invalid: [
      {
        name: "logic past the cap",
        options: 2,
        code: `export const a = 1;
export const b = 2;
export const c = 3;
`,
        errors: [{ message: "3 counted lines, past 2", line: 3, column: 1 }],
      },
      {
        name: "a stylesheet does not rescue a file whose logic is past the cap",
        options: 2,
        code: `export const a = 1;
export const b = 2;
export const c = 3;

const styles = StyleSheet.create({
  box: { padding: 8 },
  row: { padding: 4 },
});
`,
        errors: [{ message: "5 counted lines, past 2", line: 5, column: 1 }],
      },
      {
        name: "a computed create call is not a stylesheet",
        options: 3,
        code: `const styles = StyleSheet["create"]({
  box: { padding: 8 },
  row: { padding: 4 },
});
`,
        errors: [{ message: "4 counted lines, past 3", line: 1, column: 1 }],
      },
      {
        name: "a trailing comment does not excuse the code on its line",
        options: 2,
        code: `export const a = 1; // one
export const b = 2; // two
export const c = 3; // three
`,
        errors: [{ message: "3 counted lines, past 2" }],
      },
      {
        name: "a file one line past the default cap",
        code: linesOfCode(301),
        errors: [{ message: "301 counted lines, past 300", line: 301, column: 1 }],
      },
    ],
  },
  "max-complexity": {
    valid: [
      {
        name: "a function with no branches at all",
        options: 1,
        code: `export const sum = (a: number, b: number) => a + b;
`,
      },
      {
        name: "flat guards, exactly at the cap",
        options: 3,
        code: `export const rank = (a: number, b: number) => {
  if (a > 0) return 1;
  if (b > 0) return 2;
  if (a === b) return 3;
  return 0;
};
`,
      },
      {
        name: "a switch costs one point rather than one per case",
        options: 1,
        code: `export const weight = (value: string) => {
  switch (value) {
    case "a":
      return 1;
    case "b":
      return 2;
    case "c":
      return 3;
    default:
      return 0;
  }
};
`,
      },
      {
        name: "an else if is the next branch, not a decision inside the one above",
        options: 3,
        code: `export const rank = (value: number) => {
  if (value === 1) return 1;
  else if (value === 2) return 2;
  else return 0;
};
`,
      },
      {
        name: "a run of like operators is one decision",
        options: 2,
        code: `export const ready = (a: boolean, b: boolean, c: boolean, d: boolean) => {
  if (a && b && c && d) return 1;
  return 0;
};
`,
      },
      {
        name: "a default chain of ?? is not a decision",
        options: 1,
        code: `export const label = (a?: string, b?: string, c?: string) => a ?? b ?? c ?? "anon";
`,
      },
      {
        name: "a callback carries its own nesting rather than the loop's",
        options: 1,
        code: `export const defer = (rows: number[], out: (() => number)[]) => {
  for (const row of rows) {
    out.push(() => {
      if (row > 0) return row;
      return 0;
    });
  }
};
`,
      },
      {
        name: "one ternary in a tree",
        options: 1,
        code: `export const Badge = ({ on }: { on: boolean }) => <View>{on ? <On /> : <Off />}</View>;
`,
      },
      {
        name: "a function at the default cap",
        code: guards(15),
      },
    ],
    invalid: [
      {
        name: "one flat guard past the cap",
        options: 2,
        code: `export const rank = (a: number, b: number) => {
  if (a > 0) return 1;
  if (b > 0) return 2;
  if (a === b) return 3;
  return 0;
};
`,
        errors: [{ message: "3 cognitive complexity, past 2", line: 1, column: 21 }],
      },
      {
        name: "depth is what costs",
        options: 6,
        code: `export const priceOf = (rows: number[], tier?: string) => {
  let total = 0;
  for (const row of rows) {
    if (row > 0) {
      if (tier === "pro") {
        total += row * 0.8;
      } else {
        total += row;
      }
    }
  }
  return total;
};
`,
        errors: [{ message: "7 cognitive complexity, past 6", line: 1, column: 24 }],
      },
      {
        name: "an else costs a point of its own",
        options: 1,
        code: `export const rank = (value: number) => {
  if (value === 1) return 1;
  else return 0;
};
`,
        errors: [{ message: "2 cognitive complexity, past 1" }],
      },
      {
        name: "mixed operators are two decisions",
        options: 1,
        code: `export const ready = (a: boolean, b: boolean, c: boolean) => (a && b) || c;
`,
        errors: [{ message: "2 cognitive complexity, past 1" }],
      },
      {
        name: "a nested ternary costs the depth it adds",
        options: 2,
        code: `export const Badge = ({ on, muted }: { on: boolean; muted: boolean }) =>
  on ? <On /> : muted ? <Muted /> : <Off />;
`,
        errors: [{ message: "3 cognitive complexity, past 2" }],
      },
      {
        name: "every loop and a catch each cost a point",
        options: 4,
        code: `export const drain = (queue: number[], seen: Record<string, boolean>) => {
  while (queue.length > 0) queue.pop();
  do {
    queue.push(1);
  } while (queue.length < 2);
  for (const key in seen) delete seen[key];
  for (let index = 0; index < 2; index++) queue.push(index);
  try {
    queue.pop();
  } catch {
    queue.push(0);
  }
};
`,
        errors: [{ message: "5 cognitive complexity, past 4" }],
      },
      {
        name: "the callback is reported, not the function holding it",
        options: 1,
        code: `export const named = (values: number[]) =>
  values.map(value => {
    if (value === 1) return "one";
    if (value === 2) return "two";
    return "many";
  });
`,
        errors: [{ message: "2 cognitive complexity, past 1", line: 2, column: 14 }],
      },
      {
        name: "a function one point past the default cap",
        code: guards(16),
        errors: [{ message: "16 cognitive complexity, past 15", line: 1, column: 21 }],
      },
    ],
  },
  "no-unguarded-stateful-regexp": {
    valid: [
      {
        name: "non-stateful regex literal",
        code: `const RE = /[a-z]+/i;
export const has = (s: string) => RE.test(s);
`,
      },
      {
        name: "stateful regex reset before nested branch",
        code: `const RE = /[a-z]+/g;
export const has = (s: string, ok: boolean) => {
  RE.lastIndex = 0;
  if (ok) return RE.test(s);
  return false;
};
`,
      },
      {
        name: "stateful regex reset in for-loop init",
        code: `const RE = /[a-z]+/g;
export const collect = (s: string) => {
  const out: string[] = [];
  for (RE.lastIndex = 0; RE.exec(s); ) out.push("hit");
  return out;
};
`,
      },
      {
        name: "stateful regex declared inside the same function",
        code: `export const has = (s: string) => {
  const re = /[a-z]+/g;
  return re.test(s);
};
`,
      },
      {
        name: "same-scope module-level call",
        code: `const RE = /[a-z]+/g;
export const ok = RE.test("a");
`,
      },
    ],
    invalid: [
      {
        name: "shared /g regex tested without lastIndex reset",
        code: `const RE = /[a-z]+/g;
export const has = (s: string) => RE.test(s);
`,
        errors: [{ message: "resumes from the previous call's `lastIndex`" }],
      },
      {
        name: "non-dominating reset inside an if branch",
        code: `const RE = /[a-z]+/g;
export const has = (s: string, reset: boolean) => {
  if (reset) RE.lastIndex = 0;
  return RE.test(s);
};
`,
        errors: [{ message: "resumes from the previous call's `lastIndex`" }],
      },
      {
        name: "reset after the call does not guard it",
        code: `const RE = /[a-z]+/g;
export const has = (s: string) => {
  const ok = RE.test(s);
  RE.lastIndex = 0;
  return ok;
};
`,
        errors: [{ message: "resumes from the previous call's `lastIndex`" }],
      },
      {
        name: "shared /y RegExp constructor with const flags",
        code: `const FLAGS = "y";
const RE = new RegExp("[a-z]+", FLAGS);
export const match = (s: string) => RE.exec(s);
`,
        errors: [{ message: "resumes from the previous call's `lastIndex`" }],
      },
    ],
  },
});
