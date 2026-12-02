import { Effect } from "effect";

export const good = Effect.raceAll([job, Effect.never]);
