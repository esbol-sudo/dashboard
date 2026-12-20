import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { StudyGoal, StudySession } from "@/api/client";
import { Pill } from "@/components/formbits";
import { seriesVar } from "@/lib/colors";
import { dateRange, fmtDay } from "@/lib/dates";
import { tr } from "@/lib/i18n";

import { daysBefore, fmtMinutes, weekStart } from "./study";

const RANGES = [
  { id: "week", label: tr("7 days") },
  { id: "month", label: tr("30 days") },
  { id: "weeks", label: tr("12 weeks") },
] as const;
type Range = (typeof RANGES)[number]["id"];

type Row = { start: string; total: number; byGoal: Record<number, number> };

function buckets(sessions: StudySession[], range: Range, today: string): Row[] {
  const starts =
    range === "weeks"
      ? Array.from({ length: 12 }, (_, i) => daysBefore(weekStart(today), 7 * (11 - i)))
      : dateRange(daysBefore(today, range === "week" ? 6 : 29), today);
  const rows = new Map<string, Row>(
    starts.map((start) => [start, { start, total: 0, byGoal: {} }]),
  );
  for (const s of sessions) {
    const row = rows.get(range === "weeks" ? weekStart(s.day) : s.day);
    if (!row) continue;
    row.total += s.minutes;
    row.byGoal[s.goal_id] = (row.byGoal[s.goal_id] ?? 0) + s.minutes;
  }
  return [...rows.values()];
}

/** Axis marks at round times: quarters of an hour up to an hour, then whole hours. */
function axisTicks(max: number) {
  const step = max <= 60 ? 15 : ([60, 120, 180, 300, 600].find((s) => max <= s * 5) ?? 1200);
  return Array.from({ length: Math.max(2, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

/** Time per day or week, split by exam, with the same numbers as a table below. */
export function StudyChart({
  goals,
  sessions,
  today,
}: {
  goals: StudyGoal[];
  sessions: StudySession[];
  today: string;
}) {
  const [range, setRange] = useState<Range>("week");
  const rows = buckets(sessions, range, today);
  const shown = goals.filter((g) => rows.some((r) => r.byGoal[g.id]));
  const ticks = axisTicks(Math.max(...rows.map((r) => r.total)));
  const total = rows.reduce((n, r) => n + r.total, 0);
  const label = (start: string) =>
    range === "weeks" ? tr("week of {0}", fmtDay(start)) : fmtDay(start);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {RANGES.map((r) => (
          <Pill key={r.id} active={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </Pill>
        ))}
        <span className="ml-auto text-sm font-medium tabular-nums">{fmtMinutes(total)}</span>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <BarChart data={rows} barCategoryGap="25%" margin={{ top: 4, right: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis
              dataKey="start"
              tickFormatter={fmtDay}
              tickLine={false}
              axisLine={false}
              minTickGap={16}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1]]}
              tickFormatter={(v: number) => (v ? fmtMinutes(v) : "0")}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: "var(--viz-empty)" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as Row | undefined;
                if (!active || !p) return null;
                return (
                  <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
                    <div className="text-muted-foreground">{label(p.start)}</div>
                    {shown
                      .filter((g) => p.byGoal[g.id])
                      .map((g) => (
                        <div key={g.id} className="mt-1 flex items-center gap-1.5 tabular-nums">
                          <span
                            className="size-2 rounded-[2px]"
                            style={{ background: seriesVar(g.color) }}
                          />
                          {g.title}
                          <span className="ml-auto pl-3 font-medium">
                            {fmtMinutes(p.byGoal[g.id])}
                          </span>
                        </div>
                      ))}
                    <div className="mt-1 flex border-t pt-1 font-medium tabular-nums">
                      {tr("Total")}
                      <span className="ml-auto pl-3">{fmtMinutes(p.total)}</span>
                    </div>
                  </div>
                );
              }}
            />
            {(shown.length ? shown : goals.slice(0, 1)).map((g) => (
              <Bar
                key={g.id}
                stackId="time"
                dataKey={(r: Row) => r.byGoal[g.id] ?? 0}
                fill={seriesVar(g.color)}
                stroke="var(--card)"
                strokeWidth={1}
                radius={3}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {shown.map((g) => (
          <span key={g.id} className="inline-flex items-center gap-1.5 tabular-nums">
            <span className="size-2.5 rounded-[3px]" style={{ background: seriesVar(g.color) }} />
            {g.title} · {fmtMinutes(rows.reduce((n, r) => n + (r.byGoal[g.id] ?? 0), 0))}
          </span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
          {tr("Show as a table")}
        </summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-right tabular-nums">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-medium">{tr("Date")}</th>
                {shown.map((g) => (
                  <th key={g.id} className="pl-3 font-medium">
                    {g.title}
                  </th>
                ))}
                <th className="pl-3 font-medium">{tr("Total")}</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.start} className="border-t">
                  <td className="py-1.5 text-left">{label(r.start)}</td>
                  {shown.map((g) => (
                    <td key={g.id} className="pl-3">
                      {r.byGoal[g.id] ? fmtMinutes(r.byGoal[g.id]) : "—"}
                    </td>
                  ))}
                  <td className="pl-3">{r.total ? fmtMinutes(r.total) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
