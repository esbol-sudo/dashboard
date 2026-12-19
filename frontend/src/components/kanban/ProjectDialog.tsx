import { useState, type FormEvent } from "react";

import type { Project } from "@/api/client";
import { useCreateBoard, useUpdateBoard } from "@/api/dashboard";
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
import { nextColor } from "@/lib/colors";
import { canonical, tr, trData } from "@/lib/i18n";

/** Create a project (no `project`) or rename / recolour one. */
export function ProjectDialog({
  open,
  onOpenChange,
  project,
  count = 0,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project?: Pick<Project, "id" | "name" | "color">;
  count?: number;
  onCreated?: (id: number) => void;
}) {
  const create = useCreateBoard();
  const update = useUpdateBoard();
  const [name, setName] = useState(trData(project?.name ?? ""));
  const [color, setColor] = useState<string>(project?.color ?? nextColor(count));
  const pending = create.isPending || update.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = canonical(name.trim());
    if (!n) return;
    const done = { onSuccess: () => onOpenChange(false) };
    if (project) update.mutate({ id: project.id, patch: { name: n, color } }, done);
    else
      create.mutate(
        { name: n, color },
        {
          onSuccess: (b) => {
            onOpenChange(false);
            onCreated?.(b.id);
          },
        },
      );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{project ? tr("Edit project") : tr("New project")}</DialogTitle>
            <DialogDescription>
              {project
                ? tr("Name and colour show on the board, the dock and Today.")
                : tr("Each project gets its own board: Backlog, To do, In progress, Done.")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="p-name">{tr("Name")}</Label>
            <Input
              id="p-name"
              autoFocus
              required
              maxLength={100}
              placeholder={tr("LifeOS, Job search, Home…")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>{tr("Colour")}</Label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending || !name.trim()}>
              {project ? tr("Save") : tr("Create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
