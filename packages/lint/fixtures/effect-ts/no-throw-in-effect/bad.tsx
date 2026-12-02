import { Effect } from "effect";

export const bad = Effect.gen(function* () {
  yield* job;
  throw new Error("oops");
});
