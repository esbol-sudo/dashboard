import { useState, type FormEvent } from "react";

import type { Habit } from "@/api/client";
import { useDeleteHabit, useSaveHabit } from "@/api/dashboard";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { WEEKDAYS_SHORT } from "@/lib/dates";

const ALL = [1, 2, 3, 4, 5, 6, 7];

export function HabitDialog({
  open,
  onOpenChange,
  habit,
  defaultColor,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  habit?: Habit;
  defaultColor: string;
}) {
  const save = useSaveHabit();
  const del = useDeleteHabit();
  const [name, setName] = useState(habit?.name ?? "");
  const [color, setColor] = useState(habit?.color ?? defaultColor);
  const [days, setDays] = useState<number[]>(habit?.days_of_week ?? ALL);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: habit?.id, data: { name, color, days_of_week: days } },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{habit ? "Изменить привычку" : "Новая привычка"}</DialogTitle>
            <DialogDescription>Streak считается только по выбранным дням недели.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="h-name">Название</Label>
            <Input
              id="h-name"
              required
              maxLength={100}
              value={name}
              placeholder="Зарядка, чтение 20 минут…"
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label>Дни</Label>
            <ToggleGroup
              type="multiple"
              variant="outline"
              value={days.map(String)}
              onValueChange={(v) => v.length && setDays(v.map(Number).sort())}
              className="flex-wrap"
            >
              {WEEKDAYS_SHORT.map((d, i) => (
                <ToggleGroupItem key={d} value={String(i + 1)} className="px-3">
                  {d}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="flex gap-2 text-xs">
              <button type="button" className="underline" onClick={() => setDays(ALL)}>
                каждый день
              </button>
              <button type="button" className="underline" onClick={() => setDays([1, 2, 3, 4, 5])}>
                будни
              </button>
            </div>
          </div>

          <div className="grid gap-2">
            <Label>Цвет</Label>
            <ColorPicker value={color} onChange={setColor} />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {habit ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  if (confirm(`Удалить «${habit.name}» вместе с историей отметок?`)) {
                    del.mutate(habit.id, { onSuccess: () => onOpenChange(false) });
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
