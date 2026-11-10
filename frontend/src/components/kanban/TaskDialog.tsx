import { useState, type FormEvent } from "react";

import type { Task } from "@/api/client";
import { useDeleteTask, useUpdateTask } from "@/api/dashboard";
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
import { Textarea } from "@/components/ui/textarea";

import { PRIORITIES } from "./priorities";

export function TaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const update = useUpdateTask();
  const del = useDeleteTask();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [priority, setPriority] = useState(task.priority);
  const [due, setDue] = useState(task.due_date ?? "");
  const [labels, setLabels] = useState(task.labels.join(", "));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate(
      {
        id: task.id,
        patch: {
          title,
          description: description || null,
          priority,
          due_date: due || null,
          labels: labels
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean),
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Задача</DialogTitle>
            <DialogDescription>
              Создана {new Date(task.created_at).toLocaleDateString("ru-RU")}
              {task.completed_at &&
                `, выполнена ${new Date(task.completed_at).toLocaleDateString("ru-RU")}`}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="t-title">Название</Label>
            <Input
              id="t-title"
              required
              maxLength={300}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="t-desc">Описание</Label>
            <Textarea
              id="t-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>Приоритет</Label>
              <Select value={String(priority)} onValueChange={(v) => setPriority(Number(v))}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p.value} value={String(p.value)}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="t-due">Срок</Label>
              <Input id="t-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="t-labels">Метки (через запятую)</Label>
            <Input
              id="t-labels"
              value={labels}
              placeholder="работа, дом"
              onChange={(e) => setLabels(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              onClick={() =>
                confirm("Удалить задачу?") && del.mutate(task.id, { onSuccess: onClose })
              }
            >
              Удалить
            </Button>
            <Button type="submit" disabled={update.isPending}>
              Сохранить
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
