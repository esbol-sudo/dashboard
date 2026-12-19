import { addDays, differenceInCalendarDays } from "date-fns";

import type { RamadanPeriod } from "@/api/client";
import { fromISO, iso } from "@/lib/dates";

export const dayOf = (p: RamadanPeriod, n: number) => iso(addDays(fromISO(p.start), n - 1));
export const lastDay = (p: RamadanPeriod) => dayOf(p, p.days);

/** The Ramadan going on now or the next one. */
export const currentPeriod = (periods: RamadanPeriod[], today: string) =>
  periods.find((p) => lastDay(p) >= today) ?? periods[periods.length - 1];

/** Days until it starts; 0 or less once it has begun (0 is the first day). */
export const daysUntil = (p: RamadanPeriod, today: string) =>
  differenceInCalendarDays(fromISO(p.start), fromISO(today));
