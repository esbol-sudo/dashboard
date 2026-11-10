import { useState } from "react";

import type { Metric } from "@/api/client";
import { useSetEntry } from "@/api/dashboard";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

/** Inline editor for one metric's value on one day. Saves on blur / Enter. */
export function MetricQuickInput({
  metric,
  day,
  value,
}: {
  metric: Metric;
  day: string;
  value: number | null;
}) {
  const setEntry = useSetEntry();
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  // re-sync the draft when the saved value changes (render-time update, no effect)
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value === null ? "" : String(value));
  }

  if (metric.kind === "bool") {
    return (
      <Checkbox
        aria-label={metric.name}
        checked={value !== null && value > 0}
        onCheckedChange={(c) =>
          setEntry.mutate({ metricId: metric.id, day, value: c === true ? 1 : null })
        }
      />
    );
  }

  const commit = () => {
    const trimmed = draft.trim().replace(",", ".");
    const next = trimmed === "" ? null : Number(trimmed);
    if (next !== null && Number.isNaN(next)) return setDraft(value === null ? "" : String(value));
    if (next === value) return;
    setEntry.mutate({ metricId: metric.id, day, value: next });
  };

  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label={metric.name}
        inputMode="decimal"
        className="h-8 w-24 text-right tabular-nums"
        placeholder="—"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
      />
      <span className="w-8 text-sm text-muted-foreground">{metric.unit}</span>
    </div>
  );
}
