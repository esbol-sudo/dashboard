import { Check, Flame, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import type { Habit } from "@/api/client";
import { useChecks, useHabits, useToggleCheck } from "@/api/dashboard";
import { ColorDot, EmptyState, PageHeader } from "@/components/common";
import { HabitDialog } from "@/components/habits/HabitDialog";
import { YearHeatmap } from "@/components/habits/YearHeatmap";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { nextColor, seriesVar } from "@/lib/colors";
import { dateRange, daysAgoISO, fmtDay, fromISO, todayISO, WEEKDAYS_SHORT } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Last-7-days toggles: lets you fix a forgotten check on a past day. */
function WeekCells({ habit, week, checks }: { habit: Habit; week: string[]; checks: Set<string> }) {
  const toggle = useToggleCheck();
  return (
    <div className="flex gap-1">
      {week.map((d) => {
        const done = checks.has(d);
        const dow = fromISO(d).getDay() || 7;
        const scheduled = habit.days_of_week.includes(dow);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={done}
            aria-label={`${habit.name}, ${fmtDay(d)}`}
            title={fmtDay(d)}
            onClick={() => toggle.mutate({ habitId: habit.id, day: d, done: !done })}
            className={cn(
              "flex size-8 items-center justify-center rounded-md border text-white transition",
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
  const week = dateRange(daysAgoISO(6), today);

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
        title="Привычки"
        description="Отмечайте выполнение и держите серию."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Привычка
          </Button>
        }
      />

      {habits.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : !list.length ? (
        <EmptyState>Пока нет привычек. Добавьте первую, например «Зарядка» по будням.</EmptyState>
      ) : (
        <>
          <Card>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-xs text-muted-foreground">
                    <th className="pb-2 text-left font-normal">Привычка</th>
                    <th className="pb-2 font-normal">
                      <div className="flex gap-1">
                        {week.map((d) => (
                          <span key={d} className="w-8 text-center">
                            {WEEKDAYS_SHORT[(fromISO(d).getDay() + 6) % 7]}
                          </span>
                        ))}
                      </div>
                    </th>
                    <th className="pb-2 text-right font-normal">Серия</th>
                    <th className="pb-2 text-right font-normal">Рекорд</th>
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
                        <WeekCells habit={h} week={week} checks={byHabit.get(h.id) ?? new Set()} />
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
                          aria-label={`Изменить ${h.name}`}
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
                  {focus.name}: последний год
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Всего отметок: {focus.total_checks}. Нажмите на строку выше, чтобы выбрать другую
                  привычку.
                </p>
              </CardHeader>
              <CardContent>
                <YearHeatmap
                  habit={focus}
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
