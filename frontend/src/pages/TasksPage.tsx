import { useState } from "react";

import { useBoard, useBoards } from "@/api/dashboard";
import { PageHeader } from "@/components/common";
import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function TasksPage() {
  const boards = useBoards();
  const boardId = boards.data?.[0]?.id;
  const board = useBoard(boardId);
  const [label, setLabel] = useState<string | null>(null);

  const allLabels = [
    ...new Set(board.data?.columns.flatMap((c) => (c.tasks ?? []).flatMap((t) => t.labels)) ?? []),
  ].sort();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={board.data?.name ?? "Задачи"}
        description="Перетаскивайте карточки между колонками. Enter в поле внизу колонки добавляет задачу."
      />

      {allLabels.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Фильтр по меткам"
        >
          <span className="text-sm text-muted-foreground">Метки:</span>
          {[null, ...allLabels].map((l) => (
            <button
              key={l ?? "all"}
              type="button"
              onClick={() => setLabel(l)}
              aria-pressed={label === l}
            >
              <Badge variant={label === l ? "default" : "outline"} className={cn("cursor-pointer")}>
                {l ?? "все"}
              </Badge>
            </button>
          ))}
        </div>
      )}

      {board.data ? (
        <KanbanBoard board={board.data} labelFilter={label} />
      ) : (
        <div className="flex gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64 flex-1" />
          ))}
        </div>
      )}
    </div>
  );
}
