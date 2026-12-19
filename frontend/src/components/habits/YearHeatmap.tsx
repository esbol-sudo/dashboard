import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  getISODay,
  parseISO,
  startOfISOWeek,
} from "date-fns";
import { useEffect, useMemo, useRef } from "react";

import type { Habit } from "@/api/client";
import { seriesVar } from "@/lib/colors";
import { fmtDay, iso, WEEKDAYS_SHORT } from "@/lib/dates";
import { format, tr } from "@/lib/i18n";

const CELL = 11;
const GAP = 2;
const STEP = CELL + GAP;
const LEFT = 22; // weekday labels
const TOP = 14; // month labels

type Cell = { date: string; x: number; y: number; state: "done" | "missed" | "off" | "future" };

/**
 * GitHub-style grid for one habit, from `start` (1st of the habit's first month) to the end
 * of the current month. Columns are ISO weeks (Mon..Sun top to bottom).
 * Done = habit colour; scheduled but missed = neutral fill; not scheduled = outline only;
 * days before the start or in the future = faint outline.
 */
export function YearHeatmap({
  habit,
  checks,
  today,
  start,
}: {
  habit: Habit;
  checks: Set<string>;
  today: string;
  start: string;
}) {
  // on narrow screens start scrolled to the most recent weeks
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [habit.id]);

  const { cells, months, weeks } = useMemo(() => {
    const end = endOfMonth(parseISO(today));
    // start on a Monday so every column is a full week
    const first = startOfISOWeek(parseISO(start));
    const total = differenceInCalendarDays(end, first);
    const cells: Cell[] = [];
    const months: { x: number; label: string }[] = [];
    let lastMonth = -1;
    for (let i = 0; i <= total; i++) {
      const d = addDays(first, i);
      const key = iso(d);
      const week = Math.floor(i / 7);
      const dow = getISODay(d); // 1..7
      if (d.getDate() === 1 && d.getMonth() !== lastMonth) {
        lastMonth = d.getMonth();
        months.push({ x: LEFT + week * STEP, label: format(d, "LLL") });
      }
      const scheduled = habit.days_of_week.includes(dow);
      cells.push({
        date: key,
        x: LEFT + week * STEP,
        y: TOP + (dow - 1) * STEP,
        state: checks.has(key)
          ? "done"
          : key > today || key < start
            ? "future"
            : !scheduled
              ? "off"
              : "missed",
      });
    }
    return { cells, months, weeks: Math.floor(total / 7) + 1 };
  }, [habit.days_of_week, checks, today, start]);

  const width = LEFT + weeks * STEP;
  const height = TOP + 7 * STEP;
  const color = seriesVar(habit.color);
  const stateLabel = {
    done: tr("done"),
    missed: tr("missed"),
    off: tr("not scheduled"),
    future: "",
  };

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={tr("Activity: {0}", habit.name)}
          className="block"
        >
          {months.map((m, i) =>
            // skip a label that would collide with the previous one
            i > 0 && m.x - months[i - 1].x < 3 * STEP ? null : (
              <text key={m.x} x={m.x} y={9} className="fill-muted-foreground text-[10px]">
                {m.label}
              </text>
            ),
          )}
          {[0, 2, 4].map((r) => (
            <text
              key={r}
              x={0}
              y={TOP + r * STEP + CELL - 2}
              className="fill-muted-foreground text-[9px]"
            >
              {WEEKDAYS_SHORT[r]}
            </text>
          ))}
          {cells.map((c) =>
            c.state === "future" ? (
              <rect
                key={c.date}
                x={c.x + 0.5}
                y={c.y + 0.5}
                width={CELL - 1}
                height={CELL - 1}
                rx={2}
                fill="none"
                stroke="var(--viz-grid)"
                strokeOpacity={0.4}
              />
            ) : (
              <rect
                key={c.date}
                x={c.x}
                y={c.y}
                width={CELL}
                height={CELL}
                rx={2}
                fill={
                  c.state === "done" ? color : c.state === "missed" ? "var(--viz-empty)" : "none"
                }
                stroke={c.state === "off" ? "var(--viz-grid)" : "none"}
              >
                <title>{`${fmtDay(c.date)}: ${stateLabel[c.state]}`}</title>
              </rect>
            ),
          )}
        </svg>
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px]" style={{ background: color }} /> {tr("done")}
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] bg-[var(--viz-empty)]" /> {tr("missed")}
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] border border-[var(--viz-grid)]" />{" "}
          {tr("day off")}
        </span>
      </div>
    </div>
  );
}
