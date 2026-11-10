import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import type { BoardDetail, Column, Task } from "@/api/client";
import { useCreateTask, useMoveTask } from "@/api/dashboard";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { SortableTaskCard, TaskCardBody } from "./TaskCard";
import { TaskDialog } from "./TaskDialog";

type Items = Record<number, Task[]>; // column id -> ordered tasks

const colKey = (id: number) => `col-${id}`;
const isColKey = (id: UniqueIdentifier): id is string =>
  typeof id === "string" && id.startsWith("col-");
const colIdOf = (key: string) => Number(key.slice(4));

const toItems = (board: BoardDetail): Items =>
  Object.fromEntries(board.columns.map((c) => [c.id, c.tasks ?? []]));

function findColumn(items: Items, id: UniqueIdentifier): number | undefined {
  if (isColKey(id)) return colIdOf(id);
  for (const [col, tasks] of Object.entries(items)) {
    if (tasks.some((t) => t.id === id)) return Number(col);
  }
}

function QuickAdd({ boardId, columnId }: { boardId: number; columnId: number }) {
  const create = useCreateTask(boardId);
  const [title, setTitle] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    create.mutate({ column_id: columnId, title: title.trim() }, { onSuccess: () => setTitle("") });
  };
  return (
    <form onSubmit={submit} className="relative">
      <Plus className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Добавить задачу"
        aria-label="Новая задача"
        className="h-9 border-dashed bg-transparent pl-8 shadow-none"
      />
    </form>
  );
}

function KanbanColumn({
  boardId,
  column,
  tasks,
  visible,
  onOpen,
}: {
  boardId: number;
  column: Column;
  tasks: Task[];
  visible: (t: Task) => boolean;
  onOpen: (t: Task) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: colKey(column.id) });
  const shown = tasks.filter(visible);
  const overLimit = column.wip_limit !== null && tasks.length > column.wip_limit;
  return (
    <section
      aria-label={column.name}
      className="flex w-72 shrink-0 flex-col gap-3 rounded-xl bg-muted/50 p-3 md:w-auto md:min-w-0 md:flex-1"
    >
      <header className="flex items-center justify-between px-1">
        <h2 className="text-sm font-medium">{column.name}</h2>
        <span
          className={cn(
            "text-xs text-muted-foreground tabular-nums",
            overLimit && "font-medium text-destructive",
          )}
        >
          {tasks.length}
          {column.wip_limit !== null && ` / ${column.wip_limit}`}
        </span>
      </header>
      <SortableContext items={shown.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={cn(
            "flex min-h-16 flex-col gap-2 rounded-lg transition-colors",
            isOver && "bg-muted",
          )}
        >
          {shown.map((t) => (
            <SortableTaskCard key={t.id} task={t} done={column.is_done} onOpen={onOpen} />
          ))}
        </div>
      </SortableContext>
      <QuickAdd boardId={boardId} columnId={column.id} />
    </section>
  );
}

export function KanbanBoard({
  board,
  labelFilter,
}: {
  board: BoardDetail;
  labelFilter: string | null;
}) {
  const move = useMoveTask();
  const [items, setItems] = useState<Items>(() => toItems(board));
  const [active, setActive] = useState<Task | null>(null);
  const [open, setOpen] = useState<Task | null>(null);
  const origin = useRef<{ column: number; index: number } | null>(null);

  // follow server state whenever we're not mid-drag (render-time sync, no effect)
  const [syncedBoard, setSyncedBoard] = useState(board);
  if (!active && syncedBoard !== board) {
    setSyncedBoard(board);
    setItems(toItems(board));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const visible = (t: Task) => !labelFilter || t.labels.includes(labelFilter);

  const onDragStart = ({ active }: DragStartEvent) => {
    const col = findColumn(items, active.id);
    if (col === undefined) return;
    const index = items[col].findIndex((t) => t.id === active.id);
    origin.current = { column: col, index };
    setActive(items[col][index]);
  };

  // move the card between columns live, so the target column makes room for it
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findColumn(items, active.id);
    const to = findColumn(items, over.id);
    if (from === undefined || to === undefined || from === to) return;
    setItems((prev) => {
      const task = prev[from].find((t) => t.id === active.id);
      if (!task) return prev;
      const target = prev[to];
      const overIndex = isColKey(over.id)
        ? target.length
        : target.findIndex((t) => t.id === over.id);
      const index = overIndex < 0 ? target.length : overIndex;
      return {
        ...prev,
        [from]: prev[from].filter((t) => t.id !== active.id),
        [to]: [...target.slice(0, index), { ...task, column_id: to }, ...target.slice(index)],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const start = origin.current;
    origin.current = null;
    setActive(null);
    if (!over || !start) return setItems(toItems(board));

    const col = findColumn(items, active.id);
    if (col === undefined) return;
    let list = items[col];
    const from = list.findIndex((t) => t.id === active.id);
    if (!isColKey(over.id) && over.id !== active.id) {
      const to = list.findIndex((t) => t.id === over.id);
      if (to >= 0) list = arrayMove(list, from, to);
    }
    const index = list.findIndex((t) => t.id === active.id);
    if (col === start.column && index === start.index) return; // dropped where it was

    const next = { ...items, [col]: list };
    setItems(next);
    move.mutate({
      boardId: board.id,
      taskId: Number(active.id),
      columnId: col,
      afterTaskId: list[index - 1]?.id ?? null,
      beforeTaskId: list[index + 1]?.id ?? null,
      optimistic: {
        ...board,
        columns: board.columns.map((c) => ({ ...c, tasks: next[c.id] ?? [] })),
      },
    });
  };

  const doneColumns = new Set(board.columns.filter((c) => c.is_done).map((c) => c.id));

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          origin.current = null;
          setActive(null);
          setItems(toItems(board));
        }}
      >
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
          {board.columns.map((c) => (
            <KanbanColumn
              key={c.id}
              boardId={board.id}
              column={c}
              tasks={items[c.id] ?? []}
              visible={visible}
              onOpen={setOpen}
            />
          ))}
        </div>
        <DragOverlay>
          {active && (
            <div className="rotate-1 cursor-grabbing rounded-lg border bg-card p-3 shadow-lg">
              <TaskCardBody task={active} done={doneColumns.has(active.column_id)} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
      {open && <TaskDialog key={open.id} task={open} onClose={() => setOpen(null)} />}
    </>
  );
}
