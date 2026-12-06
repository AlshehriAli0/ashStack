import { Effect } from "effect";
import { HttpIncomingMessage, HttpServerRequest } from "effect/http";

export const readBody = Effect.gen(function* () {
  const req = yield* HttpServerRequest.HttpServerRequest;
  return yield* req.json.pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, 1024));
});
