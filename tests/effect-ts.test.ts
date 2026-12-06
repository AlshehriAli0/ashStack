import effectTs from "../packages/lint/dist/core/rules/effect-ts/index.js";
import { moduleTests } from "./harness.js";

moduleTests(effectTs, {
  "forward-fetch-signal": {
    valid: [
      'import { Effect } from "effect"; Effect.tryPromise(signal => fetch("/api", { signal }));',
      'import { Effect } from "effect"; Effect.tryPromise(() => fetch(request));',
      'import { Effect } from "effect"; Effect.tryPromise({ try: () => fetch("/api"), ...overrides });',
      'import { Effect } from "effect"; Effect.tryPromise(() => fetch("/api", init));',
      'import { Effect } from "effect"; Effect.tryPromise(() => fetch("/api", { ...init }));',
      'import { Effect } from "effect"; function request(fetch) { return Effect.tryPromise(() => fetch("/api")); }',
      'import { Effect } from "effect"; Effect.tryPromise(() => { const data = fetch("/api"); return data; });',
    ],
    invalid: [
      {
        code: 'import { Effect as E } from "effect"; E.tryPromise({ try: () => fetch("/api", { method: "POST" }), catch: toError });',
        errors: 1,
      },
      {
        code: 'import * as E from "effect/Effect"; E.promise(async () => { return await globalThis.fetch("/api"); });',
        errors: 1,
      },
    ],
  },
  "no-async-effect-callback": {
    valid: [
      'import { Effect } from "effect"; Effect.tryPromise({ try: async () => read(), catch: e => new ReadError(e) });',
      'import { Effect } from "effect"; Effect.sync(() => value);',
      'import { Effect } from "./local"; Effect.failSync(async () => read());',
      'import { Effect } from "effect"; Effect.try({ try: async () => read(), ...overrides });',
    ],
    invalid: [
      { code: 'import { failSync as lift } from "effect/Effect"; lift(async () => read());', errors: 1 },
      {
        code: 'import * as E from "effect"; E.Effect.try({ try: async () => read(), catch: async () => error });',
        errors: 2,
      },
      { code: 'import { Effect } from "effect"; Effect.fn("read")(async function* () { yield value; });', errors: 1 },
    ],
  },
  "no-default-abort-signal": {
    valid: [
      'import { Effect } from "effect"; Effect.tryPromise(signal => load(signal));',
      'import { Effect } from "effect"; Effect.promise(() => load());',
      'import { Effect } from "effect"; Effect.tryPromise({ try: load, catch: (error = fallback) => map(error) });',
    ],
    invalid: [
      { code: 'import { Effect } from "effect"; Effect.promise((signal = fallback) => load(signal));', errors: 1 },
      {
        code: 'import { tryPromise } from "effect/Effect"; tryPromise({ try: (...args) => load(args[0]), catch: map });',
        errors: 1,
      },
    ],
  },
  "no-detached-fork": {
    valid: ['import { Effect } from "effect"; Effect.forkScoped(job);', "other.forkDetach(job);"],
    invalid: [
      { code: 'import { Effect } from "effect"; job.pipe(Effect.forkDetach());', errors: 1 },
      { code: 'import { forkDaemon as detach } from "effect/Effect"; detach(job);', errors: 1 },
    ],
  },
  "no-eager-side-effects": {
    valid: [
      'import { Effect } from "effect"; Effect.succeed(value);',
      'import { Effect } from "effect"; Effect.succeed(() => fetch("/api"));',
      'import { Effect } from "effect"; Effect.try(() => JSON.parse(input));',
      'import { Effect } from "effect"; function wrap(JSON) { return Effect.succeed(JSON.parse(input)); }',
    ],
    invalid: [
      { code: 'import * as E from "effect"; E.Effect["succeed"](globalThis.fetch("/api"));', errors: 1 },
      { code: 'import { Effect } from "effect"; Effect.succeed(new Promise(resolve => resolve(1)));', errors: 1 },
      { code: 'import { Effect } from "effect"; Effect.fail(JSON.parse(input));', errors: 1 },
    ],
  },
  "no-empty-race": {
    valid: [
      'import { Effect } from "effect"; Effect.raceAll([job]);',
      'import { Effect } from "effect"; Effect.raceAll([...jobs]);',
      'import { Effect } from "effect"; function wrap(Effect) { return Effect.raceAll([]); }',
      'import { Effect } from "effect"; const key = "raceAll"; Effect[key]([]);',
      'import type { Effect } from "effect"; Effect.raceAll([]);',
    ],
    invalid: [
      { code: 'import { Effect as Fx } from "effect"; Fx.raceAll([]);', errors: 1 },
      { code: 'import { raceAllFirst as race } from "effect/Effect"; race([]);', errors: 1 },
      { code: 'Effect.raceAll([]); import { Effect } from "effect";', errors: 1 },
    ],
  },
  "no-empty-retry-policy": {
    valid: [
      'import { Effect } from "effect"; Effect.retry(job, { times: 1 });',
      'import { Effect } from "effect"; job.pipe(Effect.retry({ ...policy }));',
      'import { Effect } from "effect"; Effect.retry(job, policy);',
      'import { Effect } from "effect"; Effect.retry(job, { while: isTransient });',
    ],
    invalid: [
      { code: 'import { retry } from "effect/Effect"; retry(job, {});', errors: 1 },
      { code: 'import { Effect } from "effect"; job.pipe(Effect.retry({}));', errors: 1 },
    ],
  },
  "no-module-scope-run": {
    valid: [
      'import { Effect } from "effect"; export const run = () => Effect.runPromise(job);',
      'import { Effect } from "effect"; export const run = Effect.runPromiseWith(context);',
      'import { Effect } from "effect"; function run(Effect) { return Effect.runSync(job); }',
    ],
    invalid: [
      { code: 'import { runPromise as run } from "effect/Effect"; export const result = await run(job);', errors: 1 },
      { code: 'import { Effect } from "effect"; Effect.runForkWith(context)(job);', errors: 1 },
    ],
  },
  "no-throw-in-effect": {
    valid: [
      'import { Effect } from "effect"; Effect.gen(function* () { try { throw error; } catch { return 0; } });',
      'import { Effect } from "effect"; Effect.gen(function* () { return yield* Effect.try(() => { throw error; }); });',
      'import { Effect } from "effect"; Effect.gen(function* () { return yield* Effect.die(error); });',
      'import { Effect } from "effect"; Effect.gen(function* () { function callback() { throw error; } return callback; });',
      'import { Effect } from "effect"; function* generator() { throw error; } Effect.gen(generator);',
      'import { Effect } from "effect"; Effect.tryPromise({ try: load, catch() { throw error; }, ...overrides });',
    ],
    invalid: [
      { code: 'import { Effect } from "effect"; Effect.gen(function* () { throw error; });', errors: 1 },
      { code: 'import { fn } from "effect/Effect"; fn("read")(function* () { throw error; });', errors: 1 },
      {
        code: 'import { Effect } from "effect"; Effect.gen(function* () { try { yield* e; } catch { throw error; } });',
        errors: 1,
      },
      {
        code: 'import * as E from "effect/Effect"; E.tryPromise({ try: load, catch() { throw error; } });',
        errors: [{ message: /Return the mapped error/ }],
      },
    ],
  },
  "http-api-empty-schema-last": {
    valid: [
      'import { Schema } from "effect"; import { HttpApiEndpoint, HttpApiSchema } from "effect/http-api"; HttpApiEndpoint.get("a", "/a", { success: [Schema.String, HttpApiSchema.NoContent, Schema.Void] });',
      'import { Schema } from "effect"; Schema.Union([Schema.String, Schema.Void]);',
      'import { Schema } from "effect"; import { HttpApiSchema } from "effect/http-api"; Schema.Union([HttpApiSchema.Empty(204).pipe(HttpApiSchema.asNoContent()), Schema.String]);',
      'import { Schema } from "effect"; Schema.Union([Schema.Void.pipe(Schema.decodeTo(Schema.String)), Schema.Number]);',
      "const Schema = { Union: (x: unknown[]) => x, Void: 1, String: 2 }; Schema.Union([Schema.Void, Schema.String]);",
    ],
    invalid: [
      {
        code: 'import { Schema } from "effect"; import { HttpApiEndpoint, HttpApiSchema } from "effect/http-api"; HttpApiEndpoint.get("a", "/a", { success: [HttpApiSchema.NoContent, Schema.String] });',
        errors: 1,
      },
      {
        code: 'import { Schema } from "effect"; Schema.Union([Schema.Void, Schema.String]);',
        errors: 1,
      },
      {
        code: 'import { Schema } from "effect"; Schema.Union(Schema.Void, Schema.String);',
        errors: 1,
      },
      {
        code: 'import { Union, Void, String as Str } from "effect/Schema"; Union([Void, Str]);',
        errors: 1,
      },
      {
        code: 'import { Schema } from "effect"; import { HttpApiSchema } from "effect/http-api"; const EMPTY = HttpApiSchema.NoContent; Schema.Union([EMPTY, Schema.String]);',
        errors: 1,
      },
      {
        code: 'import { Schema } from "effect"; import { HttpApiMiddleware, HttpApiSchema } from "effect/http-api"; HttpApiMiddleware.Service()("Auth", { error: [HttpApiSchema.Empty(401), Schema.String] });',
        errors: 1,
      },
    ],
  },
  "require-max-body-size-on-raw-read": {
    valid: [
      'import { Effect } from "effect"; import { HttpIncomingMessage, HttpServerRequest } from "effect/http"; Effect.gen(function* () { const req = yield* HttpServerRequest.HttpServerRequest; return yield* req.json.pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, 1024)); });',
      'import { Effect } from "effect"; import { HttpIncomingMessage, HttpServerRequest } from "effect/http"; Effect.gen(function* () { const req = yield* HttpServerRequest.HttpServerRequest; return yield* Effect.provideService(req.json, HttpIncomingMessage.MaxBodySize, 1024); });',
      'import { Effect } from "effect"; import { HttpIncomingMessage, HttpServerRequest } from "effect/http"; HttpServerRequest.schemaBodyJson(MySchema).pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, 1024));',
      'import { Effect } from "effect"; import { HttpServerRequest } from "effect/http"; Effect.gen(function* () { const req = yield* HttpServerRequest.HttpServerRequest; return req.json(); });',
      'router.handle("evt", ({ request }) => request.text);',
      "const obj = { json: 1 }; export const x = obj.json;",
    ],
    invalid: [
      {
        code: 'import { Effect } from "effect"; import { HttpServerRequest } from "effect/http"; Effect.gen(function* () { const req = yield* HttpServerRequest.HttpServerRequest; return yield* req.json; });',
        errors: 1,
      },
      {
        code: 'import { Effect } from "effect"; import { HttpIncomingMessage, HttpServerRequest } from "effect/http"; Effect.gen(function* () { const req = yield* HttpServerRequest.HttpServerRequest; return yield* other.pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, 1024), Effect.flatMap(() => req.json)); });',
        errors: 1,
      },
      {
        code: 'import { Effect } from "effect"; import { HttpServerRequest } from "effect/http"; Effect.gen(function* () { const req = yield* HttpServerRequest.HttpServerRequest; return yield* req.json.pipe(Effect.provideService(OtherTag, 1024)); });',
        errors: 1,
      },
      {
        code: 'import { HttpApiBuilder } from "effect/http-api"; HttpApiBuilder.group(api, "items", h => h.handle("create", ({ request }) => request.json));',
        errors: 1,
      },
      {
        code: 'import { HttpServerRequest } from "effect/http"; export const body = HttpServerRequest.schemaBodyJson(MySchema);',
        errors: 1,
      },
      {
        code: 'import { schemaBodyJson } from "@effect/platform/HttpServerRequest"; export const body = schemaBodyJson(MySchema);',
        errors: 1,
      },
      {
        code: 'import { Effect } from "effect"; import { HttpIncomingMessage, HttpServerRequest } from "effect/http"; Effect.gen(function* () { const req = yield* HttpServerRequest.HttpServerRequest; return yield* req.stream.pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, 1024)); });',
        errors: 1,
      },
    ],
  },
});
