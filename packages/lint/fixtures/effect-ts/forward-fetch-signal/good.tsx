import { Effect } from "effect";

export const good = Effect.tryPromise(signal => fetch("/api", { signal }));
