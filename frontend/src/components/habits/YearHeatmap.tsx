import { addDays, differenceInCalendarDays, format, getISODay, parseISO, subDays } from "date-fns";
import { ru } from "date-fns/locale";
import { useEffect, useMemo, useRef } from "react";

import type { Habit } from "@/api/client";
import { seriesVar } from "@/lib/colors";
import { fmtDay, iso, WEEKDAYS_SHORT } from "@/lib/dates";

const CELL = 11;
const GAP = 2;
const STEP = CELL + GAP;
const LEFT = 22; // weekday labels
const TOP = 14; // month labels

type Cell = { date: string; x: number; y: number; state: "done" | "missed" | "off" | "future" };

/**
 * GitHub-style year grid for one habit. Columns are ISO weeks (Mon..Sun top to bottom).
 * Done = habit colour; scheduled but missed = neutral fill; not scheduled = outline only.
 */
export function YearHeatmap({
  habit,
  checks,
  today,
}: {
  habit: Habit;
  checks: Set<string>;
  today: string;
}) {
  // on narrow screens start scrolled to the most recent weeks
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [habit.id]);

  const { cells, months, weeks } = useMemo(() => {
    const end = parseISO(today);
    // start on the Monday 52 weeks back so every column is a full week
    const first = subDays(end, 7 * 52 + (getISODay(end) - 1));
    const total = differenceInCalendarDays(end, first);
    const cells: Cell[] = [];
    const months: { x: number; label: string }[] = [];
    let lastMonth = -1;
    for (let i = 0; i <= total; i++) {
      const d = addDays(first, i);
      const key = iso(d);
      const week = Math.floor(i / 7);
      const dow = getISODay(d); // 1..7
      if (dow === 1 && d.getMonth() !== lastMonth) {
        lastMonth = d.getMonth();
        months.push({ x: LEFT + week * STEP, label: format(d, "LLL", { locale: ru }) });
      }
      const scheduled = habit.days_of_week.includes(dow);
      cells.push({
        date: key,
        x: LEFT + week * STEP,
        y: TOP + (dow - 1) * STEP,
        state: checks.has(key) ? "done" : !scheduled ? "off" : key > today ? "future" : "missed",
      });
    }
    return { cells, months, weeks: Math.floor(total / 7) + 1 };
  }, [habit.days_of_week, checks, today]);

  const width = LEFT + weeks * STEP;
  const height = TOP + 7 * STEP;
  const color = seriesVar(habit.color);
  const stateLabel = {
    done: "выполнено",
    missed: "пропущено",
    off: "не запланировано",
    future: "",
  };

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Годовая активность: ${habit.name}`}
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
            c.state === "future" ? null : (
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
          <span className="size-2.5 rounded-[2px]" style={{ background: color }} /> выполнено
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] bg-[var(--viz-empty)]" /> пропущено
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-[2px] border border-[var(--viz-grid)]" /> выходной
        </span>
      </div>
    </div>
  );
}
