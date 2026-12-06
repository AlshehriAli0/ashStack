import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiSchema } from "effect/http-api";

export const endpoint = HttpApiEndpoint.get("getItem", "/items/:id", {
  success: [Schema.String, HttpApiSchema.NoContent],
});
