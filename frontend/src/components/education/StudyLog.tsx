import { useState } from "react";

import type { StudyGoal, StudySession } from "@/api/client";
import { ColorDot } from "@/components/common";
import { Button } from "@/components/ui/button";
import { fmtDayLong } from "@/lib/dates";
import { tr } from "@/lib/i18n";

import { fmtMinutes } from "./study";

const PAGE = 7; // days

/** What was studied, day by day, with the day's total. */
export function StudyLog({
  goals,
  sessions,
  onEdit,
}: {
  goals: StudyGoal[];
  sessions: StudySession[];
  onEdit: (s: StudySession) => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const byId = new Map(goals.map((g) => [g.id, g]));
  const days = new Map<string, StudySession[]>();
  for (const s of sessions) days.set(s.day, [...(days.get(s.day) ?? []), s]);

  return (
    <div className="flex flex-col gap-4">
      {[...days].slice(0, shown).map(([day, list]) => (
        <div key={day}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-muted-foreground">{fmtDayLong(day)}</span>
            <span className="font-semibold tabular-nums">
              {fmtMinutes(list.reduce((n, s) => n + s.minutes, 0))}
            </span>
          </div>
          <ul>
            {list.map((s) => {
              const g = byId.get(s.goal_id);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted/50"
                    onClick={() => onEdit(s)}
                  >
                    <ColorDot token={g?.color ?? "blue"} />
                    <span className="min-w-0 flex-1 truncate">
                      {g?.title}
                      {s.note && <span className="text-muted-foreground"> · {s.note}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums">{fmtMinutes(s.minutes)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {days.size > shown && (
        <Button variant="outline" size="sm" onClick={() => setShown(shown + 30)}>
          {tr("Show earlier days")}
        </Button>
      )}
    </div>
  );
}
