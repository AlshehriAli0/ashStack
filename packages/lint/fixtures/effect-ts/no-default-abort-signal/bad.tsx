import { Effect } from "effect";

export const bad = Effect.tryPromise((signal = fallback) => load(signal));
