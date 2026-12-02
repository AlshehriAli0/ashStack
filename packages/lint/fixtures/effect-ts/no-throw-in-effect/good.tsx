import { Effect } from "effect";

export const good = Effect.gen(function* () {
  yield* job;
  return yield* Effect.fail(new RequestError());
});
