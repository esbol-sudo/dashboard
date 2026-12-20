import { Check, Clock, Pencil, Play } from "lucide-react";

import type { StudyGoal, StudySession } from "@/api/client";
import { useSaveGoal, useStartStudyTimer } from "@/api/education";
import { ColorDot } from "@/components/common";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { GoalBar } from "./GoalBar";
import { examLabel, fmtMinutes, goalProgress } from "./study";

/** An exam: when it is, how much is done and what today asks for. */
export function GoalCard({
  goal,
  sessions,
  today,
  timerRunning,
  onLog,
  onEdit,
}: {
  goal: StudyGoal;
  sessions: StudySession[];
  today: string;
  timerRunning: boolean;
  onLog: () => void;
  onEdit: () => void;
}) {
  const start = useStartStudyTimer();
  const save = useSaveGoal();
  const p = goalProgress(goal, sessions, today);
  const soon = p.daysLeft !== null && p.daysLeft <= 14;

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
      <header className="flex items-start gap-2.5">
        <ColorDot token={goal.color} className="mt-1.5" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold break-words">{goal.title}</h3>
          <p className="text-sm text-muted-foreground">
            {goal.exam_on && p.daysLeft !== null ? (
              <>
                <span className={cn(soon && "font-medium text-foreground")}>
                  {examLabel(p.daysLeft)}
                </span>{" "}
                · {fmtDate(goal.exam_on)}
              </>
            ) : (
              <button type="button" className="text-primary hover:underline" onClick={onEdit}>
                {tr("Set the exam date")}
              </button>
            )}
          </p>
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="-mt-1 -mr-1 size-8"
          aria-label={tr("Edit {0}", goal.title)}
          title={tr("Edit")}
          onClick={onEdit}
        >
          <Pencil />
        </Button>
      </header>

      <div>
        <div className="mb-1.5 flex items-baseline gap-1.5 text-sm tabular-nums">
          <span className="text-2xl font-semibold">{fmtMinutes(p.total)}</span>
          {p.target !== null && (
            <span className="text-muted-foreground">
              {tr("of {0}", fmtMinutes(p.target))} · {Math.round((p.total / p.target) * 100)}%
            </span>
          )}
        </div>
        {p.target !== null && <GoalBar total={p.total} target={p.target} color={goal.color} />}
      </div>

      <dl className="grid grid-cols-3 gap-2 text-sm tabular-nums">
        <div>
          <dt className="text-xs text-muted-foreground">{tr("Today")}</dt>
          <dd className="font-medium">{fmtMinutes(p.today)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{tr("This week")}</dt>
          <dd className="font-medium">{fmtMinutes(p.week)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{tr("Needed a day")}</dt>
          <dd className="flex items-center gap-1 font-medium">
            {p.perDay === null ? "—" : fmtMinutes(p.perDay)}
            {p.perDay !== null && p.today >= p.perDay && (
              <Check
                className="size-4 text-[var(--series-aqua)]"
                aria-label={tr("done for today")}
              />
            )}
          </dd>
        </div>
      </dl>

      <footer className="mt-auto flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={timerRunning || start.isPending}
          onClick={() => start.mutate(goal.id)}
        >
          <Play /> {tr("Start")}
        </Button>
        <Button size="sm" variant="outline" onClick={onLog}>
          <Clock /> {tr("Log time")}
        </Button>
        {p.daysLeft !== null && p.daysLeft <= 0 && (
          <Button
            size="sm"
            variant="outline"
            disabled={save.isPending}
            onClick={() => save.mutate({ id: goal.id, data: { ...goal, passed_on: today } })}
          >
            <Check /> {tr("Exam passed")}
          </Button>
        )}
      </footer>
    </article>
  );
}
