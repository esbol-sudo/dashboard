import { useState, type FormEvent } from "react";

import type { Metric, MetricIn } from "@/api/client";
import { useDeleteMetric, useHabits, useSaveMetric } from "@/api/dashboard";
import { ColorPicker } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { tr } from "@/lib/i18n";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  metric?: Metric;
  defaultColor: string;
};

export function MetricDialog({ open, onOpenChange, metric, defaultColor }: Props) {
  const save = useSaveMetric();
  const del = useDeleteMetric();
  const habits = useHabits();
  const [form, setForm] = useState<MetricIn>(() =>
    metric
      ? {
          name: metric.name,
          unit: metric.unit,
          kind: metric.kind,
          target: metric.target,
          target_direction: metric.target_direction,
          color: metric.color,
          habit_id: metric.habit_id,
        }
      : {
          name: "",
          unit: "",
          kind: "number",
          target: null,
          target_direction: "at_least",
          color: defaultColor,
          habit_id: null,
        },
  );
  const set = <K extends keyof MetricIn>(k: K, v: MetricIn[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: metric?.id, data: { ...form, unit: form.unit || null } },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  const isBool = form.kind === "bool";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{metric ? tr("Edit metric") : tr("New metric")}</DialogTitle>
            <DialogDescription>{tr("What you want to track every day.")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="m-name">{tr("Name")}</Label>
            <Input
              id="m-name"
              required
              maxLength={100}
              value={form.name}
              placeholder={tr("Sleep, weight, steps…")}
              onChange={(e) => set("name", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>{tr("Type")}</Label>
              <Select value={form.kind} onValueChange={(v) => set("kind", v as MetricIn["kind"])}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="number">{tr("Number")}</SelectItem>
                  <SelectItem value="duration">{tr("Duration")}</SelectItem>
                  <SelectItem value="bool">{tr("Yes / no")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="m-unit">{tr("Unit")}</Label>
              <Input
                id="m-unit"
                maxLength={20}
                disabled={isBool}
                value={form.unit ?? ""}
                placeholder={form.kind === "duration" ? tr("h") : tr("kg")}
                onChange={(e) => set("unit", e.target.value)}
              />
            </div>
          </div>

          {!isBool && (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="m-target">{tr("Target (optional)")}</Label>
                <Input
                  id="m-target"
                  type="number"
                  step="any"
                  value={form.target ?? ""}
                  onChange={(e) =>
                    set("target", e.target.value === "" ? null : Number(e.target.value))
                  }
                />
              </div>
              <div className="grid gap-2">
                <Label>{tr("Target means")}</Label>
                <Select
                  value={form.target_direction}
                  onValueChange={(v) => set("target_direction", v as MetricIn["target_direction"])}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="at_least">{tr("at least")}</SelectItem>
                    <SelectItem value="at_most">{tr("at most")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid gap-2">
            <Label>{tr("Checks off habit")}</Label>
            <Select
              value={form.habit_id ? String(form.habit_id) : "none"}
              onValueChange={(v) => set("habit_id", v === "none" ? null : Number(v))}
            >
              <SelectTrigger className="w-full" aria-label={tr("Checks off habit")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{tr("No habit")}</SelectItem>
                {(habits.data ?? []).map((h) => (
                  <SelectItem key={h.id} value={String(h.id)}>
                    {h.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {form.habit_id ? (
              <p className="text-xs text-muted-foreground">
                {isBool
                  ? tr("Logging “yes” checks the habit for that day.")
                  : form.target === null || form.target === undefined
                    ? tr("Any value above 0 checks the habit for that day.")
                    : tr(
                        "A value {0} {1} checks the habit; missing it unchecks.",
                        form.target_direction === "at_most" ? tr("at most") : tr("at least"),
                        form.target,
                      )}
              </p>
            ) : null}
          </div>

          <div className="grid gap-2">
            <Label>{tr("Color")}</Label>
            <ColorPicker value={form.color ?? defaultColor} onChange={(c) => set("color", c)} />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {metric ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  if (confirm(tr("Delete “{0}” with its whole history?", metric.name))) {
                    del.mutate(metric.id, { onSuccess: () => onOpenChange(false) });
                  }
                }}
              >
                {tr("Delete")}
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={save.isPending}>
              {tr("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
