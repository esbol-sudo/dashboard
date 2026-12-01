import { Link } from "@tanstack/react-router";
import { AlertCircle, Flame } from "lucide-react";

import { useEntries, useHabits, useMetrics, useToday, useToggleCheck } from "@/api/dashboard";
import { ColorDot, EmptyState, PageHeader, StatTile } from "@/components/common";
import { TodaySchedule } from "@/components/calendar/TodaySchedule";
import { MetricQuickInput } from "@/components/metrics/MetricQuickInput";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDay, fmtDayLong, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

function MoreLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

export function TodayPage() {
  const today = todayISO();
  const summary = useToday(today);
  const habits = useHabits(today);
  const metrics = useMetrics();
  const entries = useEntries(today, today);
  const toggle = useToggleCheck();

  const due = (habits.data ?? []).filter((h) => h.due_today);
  const s = summary.data;
  const overdue = s?.tasks.filter((t) => t.overdue).length ?? 0;
  const valueOf = (metricId: number) =>
    entries.data?.find((e) => e.metric_id === metricId)?.value ?? null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Today"
        description={<span className="capitalize">{fmtDayLong(today)}</span>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatTile
          label="Habits"
          value={s ? `${s.habits_done} / ${s.habits_due}` : "—"}
          hint="done of scheduled"
        />
        <StatTile
          label="Metrics"
          value={s ? `${s.metrics_logged} / ${s.metrics_total}` : "—"}
          hint="logged today"
        />
        <StatTile
          label="Due today"
          value={s ? s.tasks.length : "—"}
          hint={overdue ? `${overdue} overdue` : "due today or earlier"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <TodaySchedule />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Habits</CardTitle>
            <CardAction>
              <MoreLink to="/habits">all habits</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {habits.isPending ? (
              <Skeleton className="h-24" />
            ) : !due.length ? (
              <EmptyState>
                No habits scheduled today. <MoreLink to="/habits">Add</MoreLink>
              </EmptyState>
            ) : (
              <ul className="flex flex-col gap-1">
                {due.map((h) => (
                  <li key={h.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/60">
                      <Checkbox
                        checked={h.done_today}
                        onCheckedChange={(c) =>
                          toggle.mutate({ habitId: h.id, day: today, done: c === true })
                        }
                      />
                      <ColorDot token={h.color} />
                      <span
                        className={cn(
                          "flex-1",
                          h.done_today && "text-muted-foreground line-through",
                        )}
                      >
                        {h.name}
                      </span>
                      {h.current_streak > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                          <Flame className="size-3.5" /> {h.current_streak}
                        </span>
                      )}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Today's metrics</CardTitle>
            <CardAction>
              <MoreLink to="/metrics">charts</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {metrics.isPending ? (
              <Skeleton className="h-24" />
            ) : !metrics.data?.length ? (
              <EmptyState>
                No metrics yet. <MoreLink to="/metrics">Add</MoreLink>
              </EmptyState>
            ) : (
              <ul className="flex flex-col gap-1">
                {metrics.data.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-2 py-1.5">
                    <ColorDot token={m.color} />
                    <span className="flex-1">{m.name}</span>
                    <MetricQuickInput metric={m} day={today} value={valueOf(m.id)} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Tasks with a due date</CardTitle>
            <CardAction>
              <MoreLink to="/tasks">board</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {!s ? (
              <Skeleton className="h-16" />
            ) : !s.tasks.length ? (
              <EmptyState>
                Nothing due today. A good day to pick something from the backlog.
              </EmptyState>
            ) : (
              <ul className="divide-y">
                {s.tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="flex-1">{t.title}</span>
                    <Badge variant="outline" className="font-normal">
                      {t.column_name}
                    </Badge>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 text-xs",
                        t.overdue ? "font-medium text-destructive" : "text-muted-foreground",
                      )}
                    >
                      {t.overdue && <AlertCircle className="size-3" />}
                      {t.overdue ? `overdue, ${fmtDay(t.due_date!)}` : "today"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
