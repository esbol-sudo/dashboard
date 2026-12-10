import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import type { Task } from "@/api/client";
import { useBoard, useBoards } from "@/api/dashboard";
import { PageHeader } from "@/components/common";
import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import { PRIORITIES } from "@/components/kanban/priorities";
import { LabelChip } from "@/components/kanban/TaskCard";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        on
          ? "border-primary/40 bg-primary/10 text-primary"
          : "border-border bg-card text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function TasksPage() {
  const boards = useBoards();
  const boardId = boards.data?.[0]?.id;
  const board = useBoard(boardId);
  const [query, setQuery] = useState("");
  const [label, setLabel] = useState<string | null>(null);
  const [priority, setPriority] = useState<number | null>(null);

  const all = useMemo(() => board.data?.columns.flatMap((c) => c.tasks ?? []) ?? [], [board.data]);
  const allLabels = [...new Set(all.flatMap((t) => t.labels))].sort();
  const doneIds = new Set(board.data?.columns.filter((c) => c.is_done).map((c) => c.id));
  const open = all.filter((t) => !doneIds.has(t.column_id));
  const today = todayISO();
  const overdue = open.filter((t) => t.due_date && t.due_date < today).length;

  const q = query.trim().toLowerCase();
  const visible = (t: Task) =>
    (!label || t.labels.includes(label)) &&
    (priority === null || t.priority === priority) &&
    (!q || t.title.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q));
  const filtering = !!(q || label || priority !== null);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={board.data?.name ?? "Tasks"}
        description={
          board.data ? (
            <>
              {open.length} open
              {overdue > 0 && <span className="text-destructive"> · {overdue} overdue</span>}
              {" · "}
              {all.length - open.length} done
            </>
          ) : undefined
        }
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks"
              aria-label="Search tasks"
              className="w-56 bg-card pl-9"
            />
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filters">
        {[...PRIORITIES.slice(1)].reverse().map((p) => (
          <Chip
            key={p.value}
            on={priority === p.value}
            onClick={() => setPriority(priority === p.value ? null : p.value)}
          >
            {p.label}
          </Chip>
        ))}
        {allLabels.length > 0 && <span className="mx-1 h-4 w-px bg-border" />}
        {allLabels.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={label === l}
            onClick={() => setLabel(label === l ? null : l)}
            className={cn(
              "rounded-md transition",
              label === l
                ? "ring-2 ring-primary/50 ring-offset-1 ring-offset-background"
                : "opacity-80 hover:opacity-100",
            )}
          >
            <LabelChip label={l} className="block py-1" />
          </button>
        ))}
        {filtering && (
          <button
            type="button"
            className="ml-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => {
              setQuery("");
              setLabel(null);
              setPriority(null);
            }}
          >
            <X className="size-3.5" /> Clear
          </button>
        )}
      </div>

      {board.data ? (
        <KanbanBoard board={board.data} visible={visible} />
      ) : (
        <div className="flex gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72 w-[19rem] shrink-0 rounded-2xl" />
          ))}
        </div>
      )}
    </div>
  );
}
