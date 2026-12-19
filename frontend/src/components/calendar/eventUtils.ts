import { addDays, differenceInMinutes, isSameDay, parseISO, startOfDay } from "date-fns";
import { format } from "@/lib/i18n";

import type { GEvent } from "@/api/client";
import { iso } from "@/lib/dates";

export const SNAP_MIN = 15;
export const snap = (min: number) => Math.round(min / SNAP_MIN) * SNAP_MIN;

export const fmtTime = (d: Date) => format(d, d.getMinutes() ? "h:mm a" : "h a");
export const fmtRange = (s: Date, e: Date) =>
  `${format(s, "h:mm")}${format(s, "a") === format(e, "a") ? "" : ` ${format(s, "a")}`} – ${format(e, "h:mm a")}`;

export const isUrl = (s: string) => /^https?:\/\//i.test(s.trim());
/** "https://lob.zoom.us/j/9336…" → "lob.zoom.us" */
export const host = (s: string) => {
  try {
    return new URL(s.trim()).hostname;
  } catch {
    return s;
  }
};

/** All-day end dates are exclusive (YYYY-MM-DD); timed events are instants. */
export function eventDays(e: GEvent): { start: Date; end: Date } {
  return { start: parseISO(e.start), end: parseISO(e.end) };
}

/** Does the event touch this calendar day (local time)? */
export function onDay(e: GEvent, day: Date): boolean {
  if (e.all_day) {
    const d = iso(day);
    return e.start <= d && d < e.end;
  }
  const s = parseISO(e.start);
  const en = parseISO(e.end);
  const d0 = startOfDay(day);
  const d1 = addDays(d0, 1);
  return s < d1 && en > d0;
}

/** Timed events that span midnight are drawn as one segment per day. */
export type Segment = {
  ev: GEvent;
  startMin: number; // minutes from the day's midnight
  endMin: number;
  col: number;
  cols: number;
};

export function daySegments(events: GEvent[], day: Date): Segment[] {
  const d0 = startOfDay(day);
  const segs = events
    .filter((e) => !e.all_day && onDay(e, day))
    .map((ev) => {
      const s = parseISO(ev.start);
      const en = parseISO(ev.end);
      const startMin = isSameDay(s, day) ? differenceInMinutes(s, d0) : 0;
      const endMin = isSameDay(en, day) ? differenceInMinutes(en, d0) : 24 * 60;
      return { ev, startMin, endMin: Math.max(endMin, startMin + 15), col: 0, cols: 1 };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  // greedy columns inside clusters of overlapping events
  let cluster: Segment[] = [];
  let clusterEnd = -1;
  let colEnds: number[] = [];
  const flush = () => {
    for (const s of cluster) s.cols = colEnds.length;
    cluster = [];
    colEnds = [];
  };
  for (const s of segs) {
    if (s.startMin >= clusterEnd) flush();
    let col = colEnds.findIndex((end) => end <= s.startMin);
    if (col < 0) {
      col = colEnds.length;
      colEnds.push(s.endMin);
    } else colEnds[col] = s.endMin;
    s.col = col;
    cluster.push(s);
    clusterEnd = Math.max(clusterEnd, s.endMin);
  }
  flush();
  return segs;
}

export const minutesToDate = (day: Date, min: number) => {
  const d = startOfDay(day);
  d.setMinutes(min);
  return d;
};
