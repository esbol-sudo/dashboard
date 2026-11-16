import { addDays, format, parseISO } from "date-fns";
import { enUS } from "date-fns/locale";

/** Calendar day in the browser's local time zone, as the API expects (YYYY-MM-DD). */
export const iso = (d: Date) => format(d, "yyyy-MM-dd");
export const todayISO = () => iso(new Date());
export const daysAgoISO = (n: number) => iso(addDays(new Date(), -n));
export const fromISO = (s: string) => parseISO(s);

export const fmtDay = (s: string) => format(parseISO(s), "MMM d", { locale: enUS });
export const fmtDayLong = (s: string) => format(parseISO(s), "EEEE, MMMM d", { locale: enUS });

/** ISO weekday labels, index 0 = Monday (ISO 1). */
export const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Inclusive list of ISO dates from start to end. */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = parseISO(start); iso(d) <= end; d = addDays(d, 1)) out.push(iso(d));
  return out;
}
