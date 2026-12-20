import { Clock, Plus, Square } from "lucide-react";
import { useState } from "react";

import type { StudyGoal, StudySession, StudyTimer } from "@/api/client";
import { useDiscardStudyTimer, useStudy } from "@/api/education";
import { EmptyState, PageHeader, StatTile } from "@/components/common";
import { GoalCard } from "@/components/education/GoalCard";
import { QuoteBanner } from "@/components/education/QuoteBanner";
import {
  daysBefore,
  fmtClock,
  fmtMinutes,
  goalProgress,
  minutesIn,
  studyStreak,
  weekStart,
} from "@/components/education/study";
import { StudyChart } from "@/components/education/StudyChart";
import { GoalDialog, SessionDialog } from "@/components/education/StudyDialogs";
import { StudyLog } from "@/components/education/StudyLog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate, iso } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { useNow } from "@/lib/useNow";

type Open =
  | { what: "goal"; goal?: StudyGoal }
  | { what: "time"; goalId?: number; session?: StudySession; timed?: number };

export function EducationPage() {
  const study = useStudy();
  const today = iso(useNow());
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const { goals = [], sessions = [], timer = null } = study.data ?? {};
  const active = goals.filter((g) => !g.passed_on);
  const passed = goals.filter((g) => g.passed_on);

  const week = weekStart(today);
  const lastWeek = minutesIn(sessions, daysBefore(week, 7), daysBefore(week, 1));
  const plan = active.reduce((n, g) => n + (goalProgress(g, sessions, today).perDay ?? 0), 0);
  const streak = studyStreak(sessions, today);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={tr("Education")}
        description={tr("Exams you are preparing for and the time you put in.")}
        actions={
          <>
            {goals.length > 0 && (
              <Button variant="outline" onClick={() => setOpen({ what: "time" })}>
                <Clock /> {tr("Log time")}
              </Button>
            )}
            <Button onClick={() => setOpen({ what: "goal" })}>
              <Plus /> {tr("Goal")}
            </Button>
          </>
        }
      />

      {timer && (
        <TimerBar
          timer={timer}
          title={goals.find((g) => g.id === timer.goal_id)?.title ?? ""}
          onStop={(timed) => setOpen({ what: "time", goalId: timer.goal_id, timed })}
        />
      )}

      {study.isPending ? (
        <Skeleton className="h-72 w-full" />
      ) : study.isError ? (
        <EmptyState>
          {tr("Some of your data didn't load. Reload the page to try again.")}
        </EmptyState>
      ) : !goals.length ? (
        <EmptyState>
          <p>{tr("No goals yet. Add an exam with its date and start logging your time.")}</p>
          <Button className="mt-3" onClick={() => setOpen({ what: "goal" })}>
            <Plus /> {tr("Add an exam")}
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label={tr("Today")}
              value={fmtMinutes(minutesIn(sessions, today, today))}
              hint={plan ? tr("needed: {0}", fmtMinutes(plan)) : undefined}
            />
            <StatTile
              label={tr("This week")}
              value={fmtMinutes(minutesIn(sessions, week, today))}
              hint={tr("last week: {0}", fmtMinutes(lastWeek))}
            />
            <StatTile
              label={tr("This month")}
              value={fmtMinutes(minutesIn(sessions, `${today.slice(0, 8)}01`, today))}
              hint={tr("all time: {0}", fmtMinutes(sessions.reduce((n, s) => n + s.minutes, 0)))}
            />
            <StatTile
              label={tr("Study streak")}
              value={tr("{0} {0|day|days}", streak)}
              hint={tr("days in a row")}
            />
          </div>

          {active.length > 0 && (
            <section
              className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2"
              aria-label={tr("Goals")}
            >
              {active.map((g) => (
                <GoalCard
                  key={g.id}
                  goal={g}
                  sessions={sessions}
                  today={today}
                  timerRunning={!!timer}
                  onLog={() => setOpen({ what: "time", goalId: g.id })}
                  onEdit={() => setOpen({ what: "goal", goal: g })}
                />
              ))}
            </section>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <CardTitle>{tr("Time spent")}</CardTitle>
              </CardHeader>
              <CardContent>
                <StudyChart goals={goals} sessions={sessions} today={today} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{tr("Study log")}</CardTitle>
              </CardHeader>
              <CardContent>
                {sessions.length ? (
                  <StudyLog
                    goals={goals}
                    sessions={sessions}
                    onEdit={(session) => setOpen({ what: "time", session })}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">{tr("Nothing logged yet.")}</p>
                )}
              </CardContent>
            </Card>
          </div>

          {passed.length > 0 && (
            <section>
              <h2 className="mb-2 text-lg font-semibold">{tr("Passed exams")}</h2>
              <ul className="divide-y rounded-2xl border bg-card">
                {passed.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-muted/50"
                      onClick={() => setOpen({ what: "goal", goal: g })}
                    >
                      <span className="min-w-0 flex-1 truncate font-medium">{g.title}</span>
                      <span className="text-muted-foreground">{fmtDate(g.passed_on!)}</span>
                      <span className="tabular-nums">
                        {fmtMinutes(goalProgress(g, sessions, today).total)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <QuoteBanner />

      {open?.what === "goal" && (
        <GoalDialog goal={open.goal} count={goals.length} onClose={close} />
      )}
      {open?.what === "time" && (
        <SessionDialog
          goals={active.length && !open.session ? active : goals}
          goalId={open.goalId}
          session={open.session}
          timed={open.timed}
          onClose={close}
        />
      )}
    </div>
  );
}

function TimerBar({
  timer,
  title,
  onStop,
}: {
  timer: StudyTimer;
  title: string;
  onStop: (minutes: number) => void;
}) {
  const discard = useDiscardStudyTimer();
  const ms = useNow(1000).getTime() - Date.parse(timer.started_at);
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-primary bg-primary/10 p-4">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-muted-foreground">{tr("Studying: {0}", title)}</div>
        <div className="text-3xl font-semibold tabular-nums">{fmtClock(ms)}</div>
      </div>
      <Button onClick={() => onStop(Math.min(24 * 60, Math.max(1, Math.round(ms / 60_000))))}>
        <Square /> {tr("Stop")}
      </Button>
      <Button
        variant="ghost"
        disabled={discard.isPending}
        onClick={() => {
          if (confirm(tr("Discard this time without saving it?"))) discard.mutate();
        }}
      >
        {tr("Discard")}
      </Button>
    </section>
  );
}
