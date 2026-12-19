import { addDays, addMonths, parseISO } from "date-fns";

import { format, LANG } from "./i18n";

/** Calendar day in the browser's local time zone, as the API expects (YYYY-MM-DD). */
export const iso = (d: Date) => format(d, "yyyy-MM-dd");
export const todayISO = () => iso(new Date());
export const daysAgoISO = (n: number) => iso(addDays(new Date(), -n));
export const fromISO = (s: string) => parseISO(s);

export const fmtDay = (s: string) => format(parseISO(s), "MMM d");
export const fmtDayLong = (s: string) => format(parseISO(s), "EEEE, MMMM d");

/** ISO weekday labels, index 0 = Monday (ISO 1). */
export const WEEKDAYS_SHORT =
  LANG === "ru"
    ? ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]
    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Inclusive list of ISO dates from start to end. */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = parseISO(start); iso(d) <= end; d = addDays(d, 1)) out.push(iso(d));
  return out;
}

/** Calendar month as YYYY-MM. */
export const monthISO = (d = new Date()) => format(d, "yyyy-MM");
export const shiftMonth = (m: string, n: number) => monthISO(addMonths(parseISO(`${m}-01`), n));
export const fmtMonth = (m: string) => format(parseISO(`${m}-01`), "MMMM yyyy");
export const fmtMonthShort = (m: string) => format(parseISO(`${m}-01`), "MMM");
export const fmtDate = (s: string) => format(parseISO(s), "MMM d, yyyy");
