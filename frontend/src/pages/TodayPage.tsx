import { Link } from "@tanstack/react-router";
import { AlertCircle, Flame } from "lucide-react";

import { useEntries, useHabits, useMetrics, useToday, useToggleCheck } from "@/api/dashboard";
import { useAppStats, useReminders } from "@/api/applications";
import { useDigest } from "@/api/jobs";
import { ColorDot, EmptyState, PageHeader, StatTile } from "@/components/common";
import { MetricQuickInput } from "@/components/metrics/MetricQuickInput";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDay, fmtDayLong, todayISO } from "@/lib/dates";
import { fmtSalary } from "@/lib/jobFormat";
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
  const digest = useDigest();
  const appStats = useAppStats();
  const reminders = useReminders();

  const due = (habits.data ?? []).filter((h) => h.due_today);
  const s = summary.data;
  const overdue = s?.tasks.filter((t) => t.overdue).length ?? 0;
  const valueOf = (metricId: number) =>
    entries.data?.find((e) => e.metric_id === metricId)?.value ?? null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Сегодня"
        description={<span className="capitalize">{fmtDayLong(today)}</span>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Привычки"
          value={s ? `${s.habits_done} / ${s.habits_due}` : "—"}
          hint="выполнено из запланированных"
        />
        <StatTile
          label="Метрики"
          value={s ? `${s.metrics_logged} / ${s.metrics_total}` : "—"}
          hint="заполнено сегодня"
        />
        <StatTile
          label="Задачи на сегодня"
          value={s ? s.tasks.length : "—"}
          hint={overdue ? `из них просрочено: ${overdue}` : "срок сегодня или раньше"}
        />
        <StatTile
          label="Вакансии дня"
          value={digest.data ? digest.data.items.length : "—"}
          hint={
            digest.data
              ? `из них сохранено: ${digest.data.items.filter((j) => j.status === "saved").length}`
              : "подборка ещё не собрана"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Привычки</CardTitle>
            <CardAction>
              <MoreLink to="/habits">все привычки</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {habits.isPending ? (
              <Skeleton className="h-24" />
            ) : !due.length ? (
              <EmptyState>
                На сегодня нет привычек. <MoreLink to="/habits">Добавить</MoreLink>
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
            <CardTitle className="text-base">Метрики за сегодня</CardTitle>
            <CardAction>
              <MoreLink to="/metrics">графики</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {metrics.isPending ? (
              <Skeleton className="h-24" />
            ) : !metrics.data?.length ? (
              <EmptyState>
                Метрик пока нет. <MoreLink to="/metrics">Добавить</MoreLink>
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
            <CardTitle className="text-base">Вакансии дня: лучшие</CardTitle>
            <CardAction>
              <MoreLink to="/jobs">вся подборка</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {digest.isPending ? (
              <Skeleton className="h-16" />
            ) : !digest.data?.items.length ? (
              <EmptyState>
                Подборка ещё не собрана. <MoreLink to="/jobs">Открыть вакансии</MoreLink>
              </EmptyState>
            ) : (
              <ul className="divide-y">
                {digest.data.items.slice(0, 3).map((j) => (
                  <li key={j.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="inline-flex h-6 min-w-9 items-center justify-center rounded-md border bg-muted px-1.5 text-xs font-semibold tabular-nums">
                      {Math.round(j.score ?? 0)}
                    </span>
                    <a
                      href={j.url}
                      target="_blank"
                      rel="noreferrer"
                      className="min-w-0 flex-1 truncate hover:underline"
                    >
                      {j.title}
                    </a>
                    <span className="text-sm text-muted-foreground">{j.company}</span>
                    {fmtSalary(j) && (
                      <Badge variant="outline" className="tabular-nums">
                        {fmtSalary(j)}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Отклики</CardTitle>
            <CardAction>
              <MoreLink to="/applications">трекер</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent className="grid gap-3">
            {appStats.data && appStats.data.total > 0 && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <span>
                  на этой неделе: <b className="tabular-nums">{appStats.data.applied_this_week}</b>
                </span>
                <span>
                  в процессе: <b className="tabular-nums">{appStats.data.active}</b>
                </span>
                <span>
                  ответили:{" "}
                  <b className="tabular-nums">{Math.round(appStats.data.response_rate * 100)}%</b>
                </span>
                <span>
                  воронка:{" "}
                  <span className="tabular-nums">
                    {appStats.data.funnel.map((f) => f.count).join(" → ")}
                  </span>
                </span>
              </div>
            )}
            {reminders.data?.length ? (
              <ul className="divide-y">
                {reminders.data.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="min-w-0 flex-1">
                      <b className="font-medium">{a.company}</b>: {a.next_action ?? "следующий шаг"}
                    </span>
                    <span
                      className={cn(
                        "text-xs",
                        a.next_action_at! < today
                          ? "font-medium text-destructive"
                          : "text-muted-foreground",
                      )}
                    >
                      {a.next_action_at! < today
                        ? `просрочено, ${fmtDay(a.next_action_at!)}`
                        : "сегодня"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Нет запланированных шагов на сегодня.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Задачи со сроком</CardTitle>
            <CardAction>
              <MoreLink to="/tasks">доска</MoreLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {!s ? (
              <Skeleton className="h-16" />
            ) : !s.tasks.length ? (
              <EmptyState>
                Нет задач со сроком на сегодня. Хороший день, чтобы взять что-то из бэклога.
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
                      {t.overdue ? `просрочено, ${fmtDay(t.due_date!)}` : "сегодня"}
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
