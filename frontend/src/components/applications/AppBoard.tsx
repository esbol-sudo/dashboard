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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { differenceInCalendarDays } from "date-fns";
import { AlertCircle, CalendarClock, FileText } from "lucide-react";
import { useRef, useState } from "react";

import type { AppStatus, Application } from "@/api/client";
import { useMoveApplication } from "@/api/applications";
import { fmtDay, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { APP_STATUSES } from "./status";

type Items = Record<AppStatus, Application[]>;

const colKey = (s: AppStatus) => `col-${s}`;
const isCol = (id: UniqueIdentifier): id is string =>
  typeof id === "string" && id.startsWith("col-");

function group(apps: Application[]): Items {
  const items = Object.fromEntries(APP_STATUSES.map((s) => [s.id, [] as Application[]])) as Items;
  for (const a of [...apps].sort((x, y) => x.position - y.position)) items[a.status].push(a);
  return items;
}

function findCol(items: Items, id: UniqueIdentifier): AppStatus | undefined {
  if (isCol(id)) return id.slice(4) as AppStatus;
  return APP_STATUSES.find((s) => items[s.id].some((a) => a.id === id))?.id;
}

export function AppCardBody({ app }: { app: Application }) {
  const today = todayISO();
  const days = differenceInCalendarDays(new Date(), new Date(app.status_changed_at));
  const due = app.next_action_at;
  const overdue = due !== null && due < today;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-sm leading-snug font-medium">{app.company}</div>
      <div className="text-sm leading-snug text-muted-foreground">{app.title}</div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span title="Days in this stage">{days}d</span>
        {app.resume_id && (
          <span className="inline-flex items-center gap-0.5" title="Has an ATS resume">
            <FileText className="size-3" /> resume
          </span>
        )}
        {due && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5",
              overdue && "font-medium text-destructive",
              due === today && "font-medium text-foreground",
            )}
            title={app.next_action ?? "Next step"}
          >
            {overdue ? <AlertCircle className="size-3" /> : <CalendarClock className="size-3" />}
            {fmtDay(due)}
          </span>
        )}
      </div>
    </div>
  );
}

function SortableCard({ app, onOpen }: { app: Application; onOpen: (id: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: app.id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(app.id)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter" && !e.defaultPrevented) onOpen(app.id);
      }}
      className={cn(
        "cursor-grab rounded-lg border bg-card p-3 shadow-xs select-none hover:shadow-sm active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <AppCardBody app={app} />
    </div>
  );
}

function Column({
  status,
  apps,
  onOpen,
}: {
  status: (typeof APP_STATUSES)[number];
  apps: Application[];
  onOpen: (id: number) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: colKey(status.id) });
  return (
    <section
      aria-label={status.label}
      className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted/50 p-3"
    >
      <header className="px-1">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">{status.label}</h2>
          <span className="text-xs text-muted-foreground tabular-nums">{apps.length}</span>
        </div>
        {status.hint && <p className="text-xs text-muted-foreground">{status.hint}</p>}
      </header>
      <SortableContext items={apps.map((a) => a.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={cn("flex min-h-24 flex-col gap-2 rounded-lg", isOver && "bg-muted")}
        >
          {apps.map((a) => (
            <SortableCard key={a.id} app={a} onOpen={onOpen} />
          ))}
        </div>
      </SortableContext>
    </section>
  );
}

export function AppBoard({
  apps,
  onOpen,
  statuses = APP_STATUSES.map((s) => s.id),
}: {
  apps: Application[];
  onOpen: (id: number) => void;
  /** columns to show, in board order (e.g. hide closed stages) */
  statuses?: AppStatus[];
}) {
  const columns = APP_STATUSES.filter((s) => statuses.includes(s.id));
  const move = useMoveApplication();
  const [items, setItems] = useState<Items>(() => group(apps));
  const [active, setActive] = useState<Application | null>(null);
  const origin = useRef<{ col: AppStatus; index: number } | null>(null);

  // follow server data whenever not mid-drag (render-time sync)
  const [synced, setSynced] = useState(apps);
  if (!active && synced !== apps) {
    setSynced(apps);
    setItems(group(apps));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = ({ active }: DragStartEvent) => {
    const col = findCol(items, active.id);
    if (!col) return;
    const index = items[col].findIndex((a) => a.id === active.id);
    origin.current = { col, index };
    setActive(items[col][index]);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findCol(items, active.id);
    const to = findCol(items, over.id);
    if (!from || !to || from === to) return;
    setItems((prev) => {
      const card = prev[from].find((a) => a.id === active.id);
      if (!card) return prev;
      const target = prev[to];
      const overIdx = isCol(over.id) ? target.length : target.findIndex((a) => a.id === over.id);
      const idx = overIdx < 0 ? target.length : overIdx;
      return {
        ...prev,
        [from]: prev[from].filter((a) => a.id !== active.id),
        [to]: [...target.slice(0, idx), { ...card, status: to }, ...target.slice(idx)],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const start = origin.current;
    origin.current = null;
    setActive(null);
    if (!over || !start) return setItems(group(apps));
    const col = findCol(items, active.id);
    if (!col) return;
    let list = items[col];
    const from = list.findIndex((a) => a.id === active.id);
    if (!isCol(over.id) && over.id !== active.id) {
      const to = list.findIndex((a) => a.id === over.id);
      if (to >= 0) list = arrayMove(list, from, to);
    }
    const index = list.findIndex((a) => a.id === active.id);
    if (col === start.col && index === start.index) return;
    const next = { ...items, [col]: list };
    setItems(next);
    move.mutate({
      id: Number(active.id),
      status: col,
      afterId: list[index - 1]?.id ?? null,
      beforeId: list[index + 1]?.id ?? null,
      optimistic: APP_STATUSES.flatMap((s) => next[s.id]),
    });
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        origin.current = null;
        setActive(null);
        setItems(group(apps));
      }}
    >
      {/* columns share the full width; scroll only when they'd get narrower than 200px */}
      <div
        className="grid gap-3 overflow-x-auto pb-2"
        style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(200px, 1fr))` }}
      >
        {columns.map((s) => (
          <Column key={s.id} status={s} apps={items[s.id]} onOpen={onOpen} />
        ))}
      </div>
      <DragOverlay>
        {active && (
          <div className="w-56 rotate-1 rounded-lg border bg-card p-3 shadow-lg">
            <AppCardBody app={active} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
