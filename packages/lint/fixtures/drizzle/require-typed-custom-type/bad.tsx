import { customType } from "drizzle-orm/pg-core";

export const money = customType({
  dataType: () => "integer",
  fromDriver: (v: number) => (v / 100).toFixed(2),
  toDriver: (v: string) => Math.round(Number.parseFloat(v) * 100),
});
