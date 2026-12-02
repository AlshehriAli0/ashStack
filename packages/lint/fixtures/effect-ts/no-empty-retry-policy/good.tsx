import { Effect } from "effect";

export const good = job.pipe(Effect.retry({ times: 2 }));
