import { useState, type FormEvent } from "react";

import type { Metric, MetricIn } from "@/api/client";
import { useDeleteMetric, useSaveMetric } from "@/api/dashboard";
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

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  metric?: Metric;
  defaultColor: string;
};

export function MetricDialog({ open, onOpenChange, metric, defaultColor }: Props) {
  const save = useSaveMetric();
  const del = useDeleteMetric();
  const [form, setForm] = useState<MetricIn>(() =>
    metric
      ? {
          name: metric.name,
          unit: metric.unit,
          kind: metric.kind,
          target: metric.target,
          target_direction: metric.target_direction,
          color: metric.color,
        }
      : {
          name: "",
          unit: "",
          kind: "number",
          target: null,
          target_direction: "at_least",
          color: defaultColor,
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
            <DialogTitle>{metric ? "Изменить метрику" : "Новая метрика"}</DialogTitle>
            <DialogDescription>Что вы хотите отслеживать каждый день.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="m-name">Название</Label>
            <Input
              id="m-name"
              required
              maxLength={100}
              value={form.name}
              placeholder="Сон, вес, шаги…"
              onChange={(e) => set("name", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>Тип</Label>
              <Select value={form.kind} onValueChange={(v) => set("kind", v as MetricIn["kind"])}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="number">Число</SelectItem>
                  <SelectItem value="duration">Длительность</SelectItem>
                  <SelectItem value="bool">Да / нет</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="m-unit">Единица</Label>
              <Input
                id="m-unit"
                maxLength={20}
                disabled={isBool}
                value={form.unit ?? ""}
                placeholder={form.kind === "duration" ? "ч" : "кг"}
                onChange={(e) => set("unit", e.target.value)}
              />
            </div>
          </div>

          {!isBool && (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="m-target">Цель (необязательно)</Label>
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
                <Label>Цель означает</Label>
                <Select
                  value={form.target_direction}
                  onValueChange={(v) => set("target_direction", v as MetricIn["target_direction"])}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="at_least">не меньше</SelectItem>
                    <SelectItem value="at_most">не больше</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid gap-2">
            <Label>Цвет</Label>
            <ColorPicker value={form.color ?? defaultColor} onChange={(c) => set("color", c)} />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {metric ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  if (confirm(`Удалить «${metric.name}» вместе со всей историей?`)) {
                    del.mutate(metric.id, { onSuccess: () => onOpenChange(false) });
                  }
                }}
              >
                Удалить
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={save.isPending}>
              Сохранить
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
