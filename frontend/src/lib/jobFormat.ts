import { formatDistanceToNowStrict } from "date-fns";
import { enUS } from "date-fns/locale";

import type { JobCard } from "@/api/client";

export function fmtSalary(job: Pick<JobCard, "salary_min" | "salary_max" | "salary_text">) {
  const { salary_min: lo, salary_max: hi } = job;
  const k = (v: number) => `$${Math.round(v / 1000)}k`;
  if (lo && hi && lo !== hi) return `${k(lo)}–${k(hi)}`;
  if (hi || lo) return k((hi || lo)!);
  return null;
}

export function ago(iso: string | null | undefined) {
  if (!iso) return null;
  return formatDistanceToNowStrict(new Date(iso), { locale: enUS, addSuffix: true });
}
