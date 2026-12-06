import { customType } from "drizzle-orm/pg-core";

export const money = customType<{ data: string; driverData: number }>({
  dataType: () => "integer",
  fromDriver: v => (v / 100).toFixed(2),
  toDriver: v => Math.round(Number.parseFloat(v) * 100),
});
