import { Effect } from "effect";

export const bad = Effect.tryPromise(() => fetch("/api"));
