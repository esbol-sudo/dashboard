import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

import type { AppStats } from "@/api/client";
import { EmptyState, StatTile } from "@/components/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDay } from "@/lib/dates";

import { FUNNEL_LABEL } from "./status";

const pct = (v: number) => `${Math.round(v * 100)}%`;
// two series -> slots 1 and 2 of the validated categorical palette, legend + tooltip
const APPLIED = "var(--series-blue)";
const RESPONDED = "var(--series-orange)";

function WeekTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="text-muted-foreground">week of {fmtDay(String(label))}</div>
      {payload.map((p) => (
        <div
          key={String(p.dataKey)}
          className="mt-0.5 flex items-center gap-2 text-popover-foreground"
        >
          <span className="size-2 rounded-sm" style={{ background: p.color }} />
          {p.name}: <span className="font-medium tabular-nums">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Funnel as horizontal bars: one hue, length = count, conversion printed beside it. */
function Funnel({ stats }: { stats: AppStats }) {
  const max = Math.max(1, ...stats.funnel.map((f) => f.count));
  return (
    <ul className="grid gap-2">
      {stats.funnel.map((f) => (
        <li key={f.stage} className="grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-3 text-sm">
          <span>{FUNNEL_LABEL[f.stage] ?? f.stage}</span>
          <span className="h-6 overflow-hidden rounded-md bg-muted">
            <span
              className="block h-full rounded-md"
              style={{
                width: `${(f.count / max) * 100}%`,
                background: APPLIED,
                minWidth: f.count ? 4 : 0,
              }}
            />
          </span>
          <span className="text-right tabular-nums">
            {f.count}
            {f.rate_from_prev !== null && (
              <span className="text-muted-foreground"> · {pct(f.rate_from_prev)}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RateTable({ title, rows }: { title: string; rows: AppStats["by_source"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {!rows.length ? (
          <p className="text-sm text-muted-foreground">No data yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 text-left font-normal" />
                <th className="pb-2 text-right font-normal">Applied</th>
                <th className="pb-2 text-right font-normal">Responded</th>
                <th className="pb-2 text-right font-normal">Rate</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t">
                  <td className="py-1.5">{r.key}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.applied}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.responded}</td>
                  <td className="py-1.5 text-right tabular-nums">{pct(r.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}

export function Analytics({ stats }: { stats: AppStats }) {
  if (!stats.applied)
    return (
      <EmptyState>
        Analytics appear after your first applications (the “Applied” stage and beyond).
      </EmptyState>
    );
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Applications"
          value={stats.applied}
          hint={`this week: ${stats.applied_this_week}`}
        />
        <StatTile
          label="Response rate"
          value={pct(stats.response_rate)}
          hint={`${stats.responded} of ${stats.applied}`}
        />
        <StatTile label="In progress" value={stats.active} hint="applied, screening, interview" />
        <StatTile
          label="Offers"
          value={stats.offers}
          hint={`rejected: ${stats.rejected}, no response: ${stats.ghosted}`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Funnel</CardTitle>
            <CardDescription>
              How many applications reached each stage; % of the previous stage
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Funnel stats={stats} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Applications per week</CardTitle>
            <CardDescription>Last 12 weeks</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer>
              <BarChart
                data={stats.weekly}
                margin={{ top: 4, right: 4, bottom: 0, left: -20 }}
                barGap={2}
              >
                <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                <XAxis
                  dataKey="week"
                  tickFormatter={fmtDay}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={16}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  content={(p) => <WeekTooltip {...p} />}
                />
                <Legend
                  iconType="square"
                  iconSize={8}
                  wrapperStyle={{ fontSize: 12, color: "var(--muted-foreground)" }}
                />
                <Bar
                  dataKey="applied"
                  name="Applied"
                  fill={APPLIED}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="responded"
                  name="Responded"
                  fill={RESPONDED}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RateTable title="By source" rows={stats.by_source} />
        <RateTable title="By resume" rows={stats.by_resume} />
      </div>
    </div>
  );
}
