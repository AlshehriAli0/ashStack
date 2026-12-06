import { Effect } from "effect";
import { HttpServerRequest } from "effect/http";

export const readBody = Effect.gen(function* () {
  const req = yield* HttpServerRequest.HttpServerRequest;
  return yield* req.json;
});
