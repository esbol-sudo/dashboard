import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertCircle, Calendar } from "lucide-react";

import type { Task } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { fmtDay, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { PRIORITIES } from "./priorities";

function PriorityMark({ priority }: { priority: number }) {
  if (!priority) return null;
  const label = PRIORITIES[priority].label;
  // bars, not colour: priority reads in any theme / for colour-blind users
  return (
    <span className="flex items-end gap-px" title={label} aria-label={`Приоритет: ${label}`}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn("w-1 rounded-sm", i <= priority ? "bg-foreground/70" : "bg-foreground/15")}
          style={{ height: 4 + i * 3 }}
        />
      ))}
    </span>
  );
}

export function TaskCardBody({ task, done }: { task: Task; done?: boolean }) {
  const today = todayISO();
  const overdue = !done && task.due_date !== null && task.due_date < today;
  const dueToday = !done && task.due_date === today;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className={cn("text-sm leading-snug", done && "text-muted-foreground line-through")}>
          {task.title}
        </span>
        <PriorityMark priority={task.priority} />
      </div>
      {(task.due_date || task.labels.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {task.due_date && (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-xs",
                overdue ? "font-medium text-destructive" : "text-muted-foreground",
                dueToday && "font-medium text-foreground",
              )}
            >
              {overdue ? <AlertCircle className="size-3" /> : <Calendar className="size-3" />}
              {overdue ? "просрочено, " : dueToday ? "сегодня, " : ""}
              {fmtDay(task.due_date)}
            </span>
          )}
          {task.labels.map((l) => (
            <Badge key={l} variant="secondary" className="px-1.5 py-0 text-[11px] font-normal">
              {l}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export function SortableTaskCard({
  task,
  done,
  onOpen,
}: {
  task: Task;
  done: boolean;
  onOpen: (t: Task) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(task)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter" && !e.defaultPrevented) onOpen(task);
      }}
      className={cn(
        "cursor-grab rounded-lg border bg-card p-3 shadow-xs transition-shadow select-none hover:shadow-sm active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <TaskCardBody task={task} done={done} />
    </div>
  );
}
