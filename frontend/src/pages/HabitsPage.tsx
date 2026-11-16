import { Check, ChevronLeft, ChevronRight, Flame, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import type { Habit } from "@/api/client";
import { useChecks, useHabits, useToggleCheck } from "@/api/dashboard";
import { ColorDot, EmptyState, PageHeader } from "@/components/common";
import { HabitDialog } from "@/components/habits/HabitDialog";
import { YearHeatmap } from "@/components/habits/YearHeatmap";
import { habitStart } from "@/lib/habits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { nextColor, seriesVar } from "@/lib/colors";
import { addDays, format, startOfISOWeek } from "date-fns";

import { dateRange, daysAgoISO, fmtDay, fromISO, iso, todayISO, WEEKDAYS_SHORT } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Mon..Sun toggles for the shown week; future days are locked. */
function WeekCells({
  habit,
  week,
  checks,
  today,
}: {
  habit: Habit;
  week: string[];
  checks: Set<string>;
  today: string;
}) {
  const toggle = useToggleCheck();
  return (
    <div className="flex gap-1">
      {week.map((d) => {
        const done = checks.has(d);
        const dow = fromISO(d).getDay() || 7;
        const scheduled = habit.days_of_week.includes(dow);
        const future = d > today;
        return (
          <button
            key={d}
            type="button"
            disabled={future}
            aria-pressed={done}
            aria-label={`${habit.name}, ${fmtDay(d)}`}
            title={fmtDay(d)}
            onClick={() => toggle.mutate({ habitId: habit.id, day: d, done: !done })}
            className={cn(
              "flex size-8 items-center justify-center rounded-md border text-white transition disabled:opacity-30",
              d === today && "ring-2 ring-ring/50",
              !done && (scheduled ? "bg-[var(--viz-empty)]" : "border-dashed bg-transparent"),
            )}
            style={
              done ? { background: seriesVar(habit.color), borderColor: "transparent" } : undefined
            }
          >
            {done && <Check className="size-4" />}
          </button>
        );
      })}
    </div>
  );
}

export function HabitsPage() {
  const today = todayISO();
  const yearStart = daysAgoISO(7 * 53);
  // calendar week Mon..Sun; step back to fix a forgotten check
  const [weekOffset, setWeekOffset] = useState(0);
  const monday = addDays(startOfISOWeek(fromISO(today)), 7 * weekOffset);
  const week = dateRange(iso(monday), iso(addDays(monday, 6)));

  const habits = useHabits(today);
  const checks = useChecks(yearStart, today);
  const [editing, setEditing] = useState<Habit | "new" | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const byHabit = useMemo(() => {
    const m = new Map<number, Set<string>>();
    for (const c of checks.data ?? []) {
      if (!m.has(c.habit_id)) m.set(c.habit_id, new Set());
      m.get(c.habit_id)!.add(c.date);
    }
    return m;
  }, [checks.data]);

  const list = habits.data ?? [];
  const focus = list.find((h) => h.id === selected) ?? list[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Habits"
        description="Check them off and keep the streak going."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Habit
          </Button>
        }
      />

      {habits.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : !list.length ? (
        <EmptyState>No habits yet. Add one, e.g. “Workout” on weekdays.</EmptyState>
      ) : (
        <>
          <Card>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-xs text-muted-foreground">
                    <th className="pb-2 text-left font-normal">Habit</th>
                    <th className="pb-2 font-normal">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6"
                          aria-label="Previous week"
                          onClick={() => setWeekOffset(weekOffset - 1)}
                        >
                          <ChevronLeft />
                        </Button>
                        {week.map((d, i) => (
                          <span
                            key={d}
                            className={cn(
                              "w-8 text-center",
                              d === today && "font-semibold text-foreground",
                            )}
                            title={fmtDay(d)}
                          >
                            {WEEKDAYS_SHORT[i]}
                          </span>
                        ))}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6"
                          aria-label="Next week"
                          disabled={weekOffset >= 0}
                          onClick={() => setWeekOffset(weekOffset + 1)}
                        >
                          <ChevronRight />
                        </Button>
                      </div>
                      {weekOffset < 0 && (
                        <button
                          type="button"
                          className="mt-1 text-xs underline"
                          onClick={() => setWeekOffset(0)}
                        >
                          {fmtDay(week[0])} – {fmtDay(week[6])} · back to this week
                        </button>
                      )}
                    </th>
                    <th className="pb-2 text-right font-normal">Streak</th>
                    <th className="pb-2 text-right font-normal">Best</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((h) => (
                    <tr
                      key={h.id}
                      className={cn("border-t", focus?.id === h.id && "bg-muted/40")}
                      onClick={() => setSelected(h.id)}
                    >
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2 font-medium">
                          <ColorDot token={h.color} />
                          {h.name}
                        </div>
                      </td>
                      <td className="py-2">
                        <div className="pl-7">
                          <WeekCells
                            habit={h}
                            week={week}
                            today={today}
                            checks={byHabit.get(h.id) ?? new Set()}
                          />
                        </div>
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          {h.current_streak > 0 && (
                            <Flame className="size-3.5 text-muted-foreground" />
                          )}
                          {h.current_streak}
                        </span>
                      </td>
                      <td className="py-2 text-right text-muted-foreground tabular-nums">
                        {h.best_streak}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${h.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing(h);
                          }}
                        >
                          <Pencil />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {focus && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ColorDot token={focus.color} />
                  {focus.name}: since{" "}
                  {format(fromISO(habitStart(focus, byHabit.get(focus.id))), "MMMM yyyy")}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Total check-ins: {focus.total_checks}. Click a row above to pick another habit.
                </p>
              </CardHeader>
              <CardContent>
                <YearHeatmap
                  habit={focus}
                  start={habitStart(focus, byHabit.get(focus.id))}
                  checks={byHabit.get(focus.id) ?? new Set()}
                  today={today}
                />
              </CardContent>
            </Card>
          )}
        </>
      )}

      {editing && (
        <HabitDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          habit={editing === "new" ? undefined : editing}
          defaultColor={nextColor(list.length)}
        />
      )}
    </div>
  );
}
