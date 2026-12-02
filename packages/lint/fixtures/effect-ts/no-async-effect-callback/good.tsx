import { Effect } from "effect";

export const good = Effect.tryPromise(async () => getValue());
