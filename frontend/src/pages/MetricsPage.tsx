import { Pencil, Plus } from "lucide-react";
import { useState } from "react";

import type { Entry, Metric } from "@/api/client";
import { useEntries, useMetrics } from "@/api/dashboard";
import { ColorDot, EmptyState, PageHeader } from "@/components/common";
import { MetricChart } from "@/components/metrics/MetricChart";
import { MetricDialog } from "@/components/metrics/MetricDialog";
import { MetricQuickInput } from "@/components/metrics/MetricQuickInput";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { nextColor } from "@/lib/colors";
import { daysAgoISO, todayISO } from "@/lib/dates";
import { fmtValue } from "@/lib/format";

const RANGES = [7, 30, 90] as const;

function summary(m: Metric, entries: Entry[], days: number) {
  const vals = entries.map((e) => e.value);
  if (m.kind === "bool") return `${vals.filter((v) => v > 0).length} of ${days} days`;
  if (!entries.length) return "no entries";
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return `average ${fmtValue(m, avg)}`;
}

export function MetricsPage() {
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [editing, setEditing] = useState<Metric | "new" | null>(null);
  const today = todayISO();
  const start = daysAgoISO(range - 1);

  const metrics = useMetrics();
  const entries = useEntries(start, today);

  const byMetric = new Map<number, Entry[]>();
  for (const e of entries.data ?? []) {
    byMetric.set(e.metric_id, [...(byMetric.get(e.metric_id) ?? []), e]);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Metrics"
        description="Daily numbers and how they trend."
        actions={
          <>
            <ToggleGroup
              type="single"
              variant="outline"
              value={String(range)}
              onValueChange={(v) => v && setRange(Number(v) as (typeof RANGES)[number])}
            >
              {RANGES.map((r) => (
                <ToggleGroupItem key={r} value={String(r)} className="px-3">
                  {r} days
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button onClick={() => setEditing("new")}>
              <Plus /> Metric
            </Button>
          </>
        }
      />

      {metrics.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : !metrics.data?.length ? (
        <EmptyState>
          No metrics yet. Add one, e.g. “Sleep, h” with a target of 8, or “Weight, lb”.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {metrics.data.map((m) => {
            const list = byMetric.get(m.id) ?? [];
            const todayValue = list.find((e) => e.date === today)?.value ?? null;
            return (
              <Card key={m.id} className="gap-4">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ColorDot token={m.color} />
                    <span>
                      {m.name}
                      {m.unit && (
                        <span className="font-normal text-muted-foreground">, {m.unit}</span>
                      )}
                    </span>
                  </CardTitle>
                  <div className="text-sm text-muted-foreground">{summary(m, list, range)}</div>
                  <CardAction className="flex items-center gap-1">
                    <MetricQuickInput metric={m} day={today} value={todayValue} />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${m.name}`}
                      onClick={() => setEditing(m)}
                    >
                      <Pencil />
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent>
                  <MetricChart metric={m} entries={list} start={start} end={today} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {editing && (
        <MetricDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          metric={editing === "new" ? undefined : editing}
          defaultColor={nextColor(metrics.data?.length ?? 0)}
        />
      )}
    </div>
  );
}
