import type { Metric } from "@/api/client";

export const fmtValue = (m: Metric, v: number) =>
  `${Number.isInteger(v) ? v : v.toFixed(1)}${m.unit ? ` ${m.unit}` : ""}`;
