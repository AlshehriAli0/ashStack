import { Effect } from "effect";

export const bad = job.pipe(Effect.retry({}));
