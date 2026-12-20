import { addDays, differenceInCalendarDays } from "date-fns";

import type { StudyGoal, StudySession } from "@/api/client";
import { fromISO, iso } from "@/lib/dates";
import { tr } from "@/lib/i18n";

export function fmtMinutes(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return tr("{0} min", m);
  return m ? tr("{0}h {1}m", h, m) : tr("{0}h", h);
}

/** Minutes logged between two days, both included. */
export const minutesIn = (sessions: StudySession[], from: string, to: string) =>
  sessions.reduce((n, s) => (s.day >= from && s.day <= to ? n + s.minutes : n), 0);

export const daysBefore = (day: string, n: number) => iso(addDays(fromISO(day), -n));
export const weekStart = (day: string) => daysBefore(day, (fromISO(day).getDay() + 6) % 7);

/** Days in a row with study, ending today, or yesterday while today is still empty. */
export function studyStreak(sessions: StudySession[], today: string) {
  const days = new Set(sessions.map((s) => s.day));
  let day = days.has(today) ? today : daysBefore(today, 1);
  let n = 0;
  for (; days.has(day); day = daysBefore(day, 1)) n++;
  return n;
}

/** Where a goal stands. `perDay` is what today asks for: it holds still while you study. */
export function goalProgress(goal: StudyGoal, sessions: StudySession[], today: string) {
  const mine = sessions.filter((s) => s.goal_id === goal.id);
  const total = mine.reduce((n, s) => n + s.minutes, 0);
  const done = minutesIn(mine, today, today);
  const target = goal.target_hours ? Math.round(goal.target_hours * 60) : null;
  const daysLeft = goal.exam_on
    ? differenceInCalendarDays(fromISO(goal.exam_on), fromISO(today))
    : null;
  const left = target === null ? null : Math.max(0, target - (total - done));
  const perDay =
    left !== null && daysLeft !== null && daysLeft > 0 ? Math.ceil(left / daysLeft) : null;
  return {
    total,
    today: done,
    week: minutesIn(mine, weekStart(today), today),
    target,
    daysLeft,
    perDay,
  };
}

/** "Exam in 45 days", "Exam today"... */
export function examLabel(daysLeft: number) {
  if (daysLeft > 0) return tr("exam in {0} {0|day|days}", daysLeft);
  return daysLeft === 0 ? tr("exam today") : tr("the exam has passed");
}

/** Elapsed time as 1:05:09. */
export function fmtClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
