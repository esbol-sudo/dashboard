import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

import type { Entry, Metric } from "@/api/client";
import { seriesVar } from "@/lib/colors";
import { dateRange, fmtDay } from "@/lib/dates";
import { fmtValue } from "@/lib/format";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

type Point = { date: string; value: number | null };

function ChartTooltip({ active, payload, metric }: TooltipContentProps & { metric: Metric }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Point;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="text-muted-foreground">{fmtDay(p.date)}</div>
      <div className="mt-0.5 font-medium text-popover-foreground tabular-nums">
        {p.value === null ? tr("no entry") : fmtValue(metric, p.value)}
      </div>
    </div>
  );
}

/** Single-series trend for one metric: 2px line, light area, dashed target line. */
export function MetricChart({
  metric,
  entries,
  start,
  end,
}: {
  metric: Metric;
  entries: Entry[];
  start: string;
  end: string;
}) {
  const data = useMemo<Point[]>(() => {
    const byDate = new Map(entries.map((e) => [e.date, e.value]));
    return dateRange(start, end).map((d) => ({ date: d, value: byDate.get(d) ?? null }));
  }, [entries, start, end]);

  if (metric.kind === "bool") return <BoolStrip metric={metric} data={data} />;

  const color = seriesVar(metric.color);
  const gradientId = `fill-${metric.id}`;

  return (
    <div className="h-44 w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis
            dataKey="date"
            tickFormatter={fmtDay}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={52}
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          />
          {metric.target !== null && (
            <ReferenceLine
              y={metric.target}
              stroke="var(--muted-foreground)"
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
              label={{
                value: tr("target {0}", metric.target),
                position: "insideTopRight",
                fill: "var(--muted-foreground)",
                fontSize: 11,
              }}
            />
          )}
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
            content={(p) => <ChartTooltip {...p} metric={metric} />}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            connectNulls
            dot={data.length <= 31 ? { r: 3, strokeWidth: 0, fill: color } : false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)", fill: color }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Yes/no metric: one cell per day, filled when "yes". */
function BoolStrip({ metric, data }: { metric: Metric; data: Point[] }) {
  return (
    <div>
      <div className="flex flex-wrap gap-1">
        {data.map((p) => {
          const yes = p.value !== null && p.value > 0;
          const label = `${fmtDay(p.date)}: ${p.value === null ? tr("no entry") : yes ? tr("yes") : tr("no")}`;
          return (
            <span
              key={p.date}
              title={label}
              aria-label={label}
              className={cn("size-4 rounded-[3px]", !yes && "bg-[var(--viz-empty)]")}
              style={yes ? { background: seriesVar(metric.color) } : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}
