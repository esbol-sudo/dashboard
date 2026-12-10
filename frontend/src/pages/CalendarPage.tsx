import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfISOWeek,
  endOfMonth,
  format,
  formatDistanceToNowStrict,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfISOWeek,
  startOfMonth,
} from "date-fns";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Layers,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  calColor,
  CALENDAR_CONNECT_URL,
  useCalendars,
  useEvents,
  useGoogleStatus,
  useSelectCalendars,
  useSyncNow,
  useSyncStatus,
  useUpdateEvent,
} from "@/api/calendar";
import type { GEvent } from "@/api/client";
import { EventDialog, type Draft } from "@/components/calendar/EventDialog";
import { onDay } from "@/components/calendar/eventUtils";
import { TimeGrid } from "@/components/calendar/TimeGrid";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { iso, todayISO, WEEKDAYS_SHORT } from "@/lib/dates";
import { cn } from "@/lib/utils";

type View = "day" | "week" | "month";
const VIEW_KEY = "lifeos.calendar.view";
const MAX_IN_CELL = 3;

function loadView(): View {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    if (v === "day" || v === "week" || v === "month") return v;
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia("(max-width: 767px)").matches ? "day" : "week";
}

function SyncPill() {
  const status = useSyncStatus();
  const syncNow = useSyncNow();
  const google = useGoogleStatus();
  const s = status.data;
  if (!s) return null;
  if (!s.connected) {
    if (google.data && !google.data.configured) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex items-center gap-1.5 px-2 text-sm text-muted-foreground">
              <CloudOff className="size-4" /> LifeOS only
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            To sync with Google, set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env and restart
            the api.
          </TooltipContent>
        </Tooltip>
      );
    }
    return (
      <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
        <a href={CALENDAR_CONNECT_URL}>
          <CloudOff /> Connect Google
        </a>
      </Button>
    );
  }
  const busy = syncNow.isPending || s.pending > 0;
  const label = s.error
    ? "Sync problem"
    : busy
      ? "Syncing…"
      : s.last_synced_at
        ? `Synced ${formatDistanceToNowStrict(parseISO(s.last_synced_at))} ago`
        : "Not synced yet";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => syncNow.mutate(0)}
          disabled={syncNow.isPending}
          className={cn("text-muted-foreground", s.error && "text-destructive")}
        >
          {s.error ? <AlertTriangle /> : busy ? <RefreshCw className="animate-spin" /> : <Cloud />}
          <span className="hidden sm:inline">{label}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {s.error ?? "Two-way sync with Google Calendar. Click to sync now."}
      </TooltipContent>
    </Tooltip>
  );
}

function CalendarsPopover() {
  const cals = useCalendars();
  const select = useSelectCalendars();
  const google = (cals.data ?? []).filter((c) => c.google);
  const toggle = (id: string, on: boolean) => {
    const shown = google.filter((c) => c.shown).map((c) => c.id);
    select.mutate(on ? [...shown, id] : shown.filter((x) => x !== id));
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Calendars">
          <Layers />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <p className="mb-3 text-sm font-medium">Calendars</p>
        <div className="grid gap-2.5">
          {(cals.data ?? [])
            .filter((c) => !c.google)
            .map((c) => (
              <div key={c.id} className="flex items-center gap-2 text-sm">
                <span className="size-3.5 rounded" style={{ background: calColor(c.color) }} />
                {c.name}
                <span className="ml-auto text-xs text-muted-foreground">this app</span>
              </div>
            ))}
          {google.length > 0 && (
            <p className="mt-1 text-xs font-medium text-muted-foreground">Google</p>
          )}
          {google.map((c) => (
            <label key={c.id} className="flex min-w-0 cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={c.shown}
                disabled={select.isPending}
                onCheckedChange={(v) => toggle(c.id, v === true)}
                style={
                  c.shown ? { background: c.color, borderColor: c.color } : { borderColor: c.color }
                }
              />
              <span className="truncate" title={c.name}>
                {c.name}
              </span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function MonthGrid({
  days,
  anchor,
  events,
  onOpen,
  onCreate,
  onDay: openDay,
}: {
  days: Date[];
  anchor: Date;
  events: GEvent[];
  onOpen: (e: GEvent) => void;
  onCreate: (d: Date) => void;
  onDay: (d: Date) => void;
}) {
  const today = todayISO();
  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft">
      <div className="overflow-x-auto">
        <div className="grid min-w-[720px] grid-cols-[repeat(7,minmax(0,1fr))]">
          {WEEKDAYS_SHORT.map((w) => (
            <div
              key={w}
              className="border-b border-border/70 px-3 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
            >
              {w}
            </div>
          ))}
          {days.map((d, i) => {
            const list = events.filter((e) => onDay(e, d));
            const key = iso(d);
            const isToday = key === today;
            return (
              <section
                key={key}
                onClick={(e) => e.target === e.currentTarget && onCreate(d)}
                className={cn(
                  "flex min-h-32 min-w-0 cursor-pointer flex-col gap-0.5 border-border/50 p-1.5 transition-colors hover:bg-muted/30 lg:min-h-36",
                  i % 7 !== 0 && "border-l",
                  i >= 7 && "border-t",
                  !isSameMonth(d, anchor) && "bg-muted/30 text-muted-foreground",
                )}
              >
                <button
                  type="button"
                  className={cn(
                    "mb-0.5 flex size-7 items-center justify-center rounded-full text-sm tabular-nums hover:bg-muted",
                    isToday &&
                      "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
                  )}
                  onClick={() => openDay(d)}
                >
                  {format(d, "d")}
                </button>
                {list.slice(0, MAX_IN_CELL).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onOpen(e)}
                    className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-xs transition hover:bg-muted"
                    style={
                      e.all_day
                        ? {
                            background: `color-mix(in oklab, ${calColor(e.color)} 20%, var(--card))`,
                          }
                        : undefined
                    }
                  >
                    {!e.all_day && (
                      <span
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ background: calColor(e.color) }}
                      />
                    )}
                    {!e.all_day && (
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {format(parseISO(e.start), "h:mma").toLowerCase()}
                      </span>
                    )}
                    <span className="truncate font-medium">{e.title}</span>
                  </button>
                ))}
                {list.length > MAX_IN_CELL && (
                  <button
                    type="button"
                    className="px-1.5 text-left text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => openDay(d)}
                  >
                    +{list.length - MAX_IN_CELL} more
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CalendarPage() {
  const [view, setViewState] = useState<View>(loadView);
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [draft, setDraft] = useState<Draft | null>(null);
  const cals = useCalendars();
  const update = useUpdateEvent();
  const syncNow = useSyncNow();

  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* storage unavailable */
    }
  };

  // catch up with Google when the page opens (skipped if a pass ran in the last minute)
  const { mutate: sync } = syncNow;
  useEffect(() => sync(60), [sync]);

  const days = useMemo(() => {
    if (view === "day") return [anchor];
    if (view === "week")
      return Array.from({ length: 7 }, (_, i) => addDays(startOfISOWeek(anchor), i));
    const first = startOfISOWeek(startOfMonth(anchor));
    const n = differenceInCalendarDays(endOfISOWeek(endOfMonth(anchor)), first) + 1;
    return Array.from({ length: n }, (_, i) => addDays(first, i));
  }, [view, anchor]);
  const start = days[0].toISOString();
  const end = addDays(days[days.length - 1], 1).toISOString();
  const events = useEvents(start, end);

  const step = (dir: 1 | -1) =>
    setAnchor((a) =>
      view === "month" ? addMonths(a, dir) : addDays(a, (view === "week" ? 7 : 1) * dir),
    );

  const newAt = (d: Date) => {
    const s = new Date(d);
    s.setMinutes(0, 0, 0);
    if (s.getHours() < 8) s.setHours(9);
    setDraft({ mode: "new", start: s, end: new Date(s.getTime() + 3600_000), allDay: false });
  };

  // keyboard: ← → to move, t today, d/w/m views, n new event
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || draft) return;
      if (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      const k = e.key.toLowerCase();
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
      else if (k === "t") setAnchor(startOfDay(new Date()));
      else if (k === "d") setView("day");
      else if (k === "w") setView("week");
      else if (k === "m") setView("month");
      else if (k === "n") newAt(new Date());
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const title =
    view === "month"
      ? format(anchor, "MMMM yyyy")
      : view === "week"
        ? isSameMonth(days[0], days[6])
          ? format(days[0], "MMMM yyyy")
          : `${format(days[0], "MMM")} – ${format(days[6], "MMM yyyy")}`
        : format(anchor, "EEEE, MMMM d");
  const list = events.data ?? [];
  const openDay = (d: Date) => {
    setAnchor(startOfDay(d));
    setView("day");
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto flex items-center gap-1">
          <h1 className="mr-2 text-[26px] leading-tight font-semibold tracking-tight">{title}</h1>
        </div>
        <SyncPill />
        <div className="flex items-center rounded-lg border bg-card shadow-xs">
          <Button variant="ghost" size="icon-sm" aria-label="Previous" onClick={() => step(-1)}>
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="px-2.5"
            onClick={() => setAnchor(startOfDay(new Date()))}
          >
            Today
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next" onClick={() => step(1)}>
            <ChevronRight />
          </Button>
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          value={view}
          onValueChange={(v) => v && setView(v as View)}
          className="bg-card"
        >
          <ToggleGroupItem value="day" className="px-3">
            Day
          </ToggleGroupItem>
          <ToggleGroupItem value="week" className="px-3">
            Week
          </ToggleGroupItem>
          <ToggleGroupItem value="month" className="px-3">
            Month
          </ToggleGroupItem>
        </ToggleGroup>
        <CalendarsPopover />
        <Button onClick={() => newAt(view === "day" ? anchor : new Date())} disabled={!cals.data}>
          <Plus /> New
        </Button>
      </div>

      {events.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm"
        >
          <span className="min-w-0 break-words">Couldn't load events: {events.error.message}</span>
          <Button size="sm" variant="outline" onClick={() => void events.refetch()}>
            Retry
          </Button>
        </div>
      )}

      {events.isPending && !events.isError ? (
        <Skeleton className="h-[calc(100svh-11.5rem)] rounded-2xl" />
      ) : view === "month" ? (
        <MonthGrid
          days={days}
          anchor={anchor}
          events={list}
          onOpen={(e) => setDraft({ mode: "edit", event: e })}
          onCreate={(d) => newAt(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9))}
          onDay={openDay}
        />
      ) : (
        <TimeGrid
          key={view}
          days={days}
          events={list}
          onDayClick={view === "week" ? openDay : undefined}
          onOpen={(e) => setDraft({ mode: "edit", event: e })}
          onCreate={(s, e, allDay) => setDraft({ mode: "new", start: s, end: e, allDay })}
          onMove={(ev, s, e) =>
            update.mutate({
              id: ev.id,
              patch: { start: s.toISOString(), end: e.toISOString() },
              optimistic: { start: s.toISOString(), end: e.toISOString() },
            })
          }
        />
      )}

      {draft && cals.data && (
        <EventDialog
          key={draft.mode === "edit" ? draft.event.id : "new"}
          draft={draft}
          calendars={cals.data}
          onClose={() => setDraft(null)}
        />
      )}
      <p className="text-xs text-muted-foreground">
        Drag on the grid to create, drag an event to move it, pull its bottom edge to resize. Keys:
        ← → · T today · D / W / M · N new.
      </p>
    </div>
  );
}
