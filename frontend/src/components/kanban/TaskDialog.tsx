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
import { LOCALE, tr } from "@/lib/i18n";

export function TaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const update = useUpdateTask();
  const del = useDeleteTask();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [priority, setPriority] = useState(task.priority);
  const [due, setDue] = useState(task.due_date ?? "");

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
            <DialogTitle>{tr("Task")}</DialogTitle>
            <DialogDescription>
              {tr(
                "Created {0}{1}",
                new Date(task.created_at).toLocaleDateString(LOCALE),
                task.completed_at &&
                  tr(", completed {0}", new Date(task.completed_at).toLocaleDateString(LOCALE)),
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="t-title">{tr("Name")}</Label>
            <Input
              id="t-title"
              required
              maxLength={300}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="t-desc">{tr("Description")}</Label>
            <Textarea
              id="t-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>{tr("Priority")}</Label>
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
              <Label htmlFor="t-due">{tr("Due")}</Label>
              <Input id="t-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              onClick={() =>
                confirm(tr("Delete this task?")) && del.mutate(task.id, { onSuccess: onClose })
              }
            >
              {tr("Delete")}
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {tr("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
