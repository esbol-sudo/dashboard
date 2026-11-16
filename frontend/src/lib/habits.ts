import type { Habit } from "@/api/client";

import { iso } from "./dates";

/** The habit's history starts on the 1st of the month it was created (or of its earliest check). */
export function habitStart(habit: Habit, checks?: Set<string>): string {
  let first = iso(new Date(habit.created_at));
  for (const d of checks ?? []) if (d < first) first = d;
  return `${first.slice(0, 7)}-01`;
}
