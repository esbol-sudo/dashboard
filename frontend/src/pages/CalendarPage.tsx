import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfISOWeek,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfISOWeek,
  startOfMonth,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  Plus,
  Settings2,
  Trash2,
  Video,
} from "lucide-react";
import { useMemo, useState } from "react";

import {
  CALENDAR_CONNECT_URL,
  useCalendars,
  useCreateEvent,
  useDeleteEvent,
  useEvents,
  useSelectCalendars,
} from "@/api/calendar";
import type { GCalendar, GEvent } from "@/api/client";
import { useGoogleStatus } from "@/api/resumes";
import { EmptyState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { iso, todayISO, WEEKDAYS_SHORT } from "@/lib/dates";
import { cn } from "@/lib/utils";

const time = (s: string) => format(parseISO(s), "h:mm a");
const isUrl = (s: string) => /^https?:\/\//i.test(s.trim());
/** "https://lob.zoom.us/j/9336…" → "lob.zoom.us" */
const host = (s: string) => {
  try {
    return new URL(s.trim()).hostname;
  } catch {
    return s;
  }
};

/** Does the event touch this calendar day (local time)? All-day end dates are exclusive. */
function onDay(e: GEvent, day: Date): boolean {
  const d = iso(day);
  if (e.all_day) return e.start <= d && d < e.end;
  const s = parseISO(e.start);
  const en = parseISO(e.end);
  return isSameDay(s, day) || (s < day && en > day);
}

function EventChip({
  e,
  onOpen,
  compact = false,
}: {
  e: GEvent;
  onOpen: (e: GEvent) => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(e)}
      title={e.title}
      className={cn(
        "w-full min-w-0 overflow-hidden rounded-md border-l-4 bg-muted/60 text-left break-words hover:bg-muted",
        compact ? "px-1.5 py-0.5 text-xs" : "px-2.5 py-2 text-sm",
      )}
      style={{ borderLeftColor: e.color }}
    >
      {compact ? (
        <div className="truncate">
          {!e.all_day && (
            <span className="mr-1 text-muted-foreground tabular-nums">
              {format(parseISO(e.start), "h:mma").toLowerCase()}
            </span>
          )}
          <span className="font-medium">{e.title}</span>
        </div>
      ) : (
        <>
          <div className="text-xs text-muted-foreground tabular-nums">
            {e.all_day ? "All day" : `${time(e.start)} – ${time(e.end)}`}
          </div>
          <div className="line-clamp-3 font-medium">{e.title}</div>
          {e.location && (
            <div className="mt-0.5 truncate text-xs text-muted-foreground">
              {isUrl(e.location) ? host(e.location) : e.location}
            </div>
          )}
        </>
      )}
    </button>
  );
}

function EventDialog({
  event,
  calendars,
  onClose,
}: {
  event: GEvent | null;
  calendars: GCalendar[];
  onClose: () => void;
}) {
  const del = useDeleteEvent();
  if (!event) return null;
  const cal = calendars.find((c) => c.id === event.calendar_id);
  const when = event.all_day
    ? `${format(parseISO(event.start), "EEE, MMM d")} · all day`
    : `${format(parseISO(event.start), "EEE, MMM d · h:mm a")} – ${time(event.end)}`;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{event.title}</DialogTitle>
          <DialogDescription>{when}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 text-sm">
          {cal && (
            <div className="flex items-center gap-2">
              <span className="size-3 rounded-full" style={{ background: cal.color }} />
              {cal.name}
            </div>
          )}
          {event.location &&
            (isUrl(event.location) ? (
              <a
                className="flex min-w-0 items-center gap-2 underline"
                href={event.location.trim()}
                target="_blank"
                rel="noreferrer"
              >
                <Video className="size-4 shrink-0" />
                <span className="truncate">Join on {host(event.location)}</span>
              </a>
            ) : (
              <div className="flex min-w-0 items-center gap-2">
                <MapPin className="size-4 shrink-0" />
                <span className="break-words">{event.location}</span>
              </div>
            ))}
          {event.meet_url && (
            <a
              className="flex items-center gap-2 underline"
              href={event.meet_url}
              target="_blank"
              rel="noreferrer"
            >
              <Video className="size-4" /> Join video call
            </a>
          )}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {cal?.writable ? (
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={del.isPending}
              onClick={() => {
                if (confirm(`Delete “${event.title}” from Google Calendar?`)) {
                  del.mutate(
                    { calendar_id: event.calendar_id, event_id: event.id },
                    { onSuccess: onClose },
                  );
                }
              }}
            >
              <Trash2 /> Delete
            </Button>
          ) : (
            <span />
          )}
          {event.url && (
            <Button asChild variant="outline">
              <a href={event.url} target="_blank" rel="noreferrer">
                Open in Google <ExternalLink />
              </a>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewEventDialog({
  open,
  onOpenChange,
  calendars,
  defaultDay,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  calendars: GCalendar[];
  defaultDay: string;
}) {
  const create = useCreateEvent();
  const writable = calendars.filter((c) => c.writable);
  const [title, setTitle] = useState("");
  const [calId, setCalId] = useState(
    writable.find((c) => c.primary)?.id ?? writable[0]?.id ?? "primary",
  );
  const [day, setDay] = useState(defaultDay);
  const [allDay, setAllDay] = useState(false);
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("11:00");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const base = {
      calendar_id: calId,
      title,
      location: location || null,
      description: description || null,
    };
    const body = allDay
      ? { ...base, all_day: true, start_date: day }
      : {
          ...base,
          all_day: false,
          // local wall time → absolute instant with the browser's offset
          start: new Date(`${day}T${from}`).toISOString(),
          end: new Date(`${day}T${to}`).toISOString(),
        };
    create.mutate(body, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>New event</DialogTitle>
            <DialogDescription>Saved straight to your Google Calendar.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="ev-title">Title</Label>
            <Input
              id="ev-title"
              required
              maxLength={300}
              value={title}
              placeholder="Interview with Acme, focus block…"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>Calendar</Label>
            <Select value={calId} onValueChange={setCalId}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {writable.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="grid gap-2">
              <Label htmlFor="ev-day">Date</Label>
              <Input
                id="ev-day"
                type="date"
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </div>
            <label className="flex h-9 items-center gap-2 text-sm">
              <Switch checked={allDay} onCheckedChange={setAllDay} /> All day
            </label>
          </div>
          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="ev-from">Starts</Label>
                <Input
                  id="ev-from"
                  type="time"
                  required
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ev-to">Ends</Label>
                <Input
                  id="ev-to"
                  type="time"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="ev-loc">Location or link (optional)</Label>
            <Input
              id="ev-loc"
              maxLength={300}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ev-desc">Notes (optional)</Label>
            <Textarea
              id="ev-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !writable.length}>
              Add event
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type View = "month" | "week";
const VIEW_KEY = "lifeos.calendar.view";
const MAX_IN_CELL = 4;

function loadView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "week" ? "week" : "month";
  } catch {
    return "month";
  }
}

export function CalendarPage() {
  const status = useGoogleStatus();
  const connected = !!status.data?.calendar;
  const [view, setViewState] = useState<View>(loadView);
  const [anchor, setAnchor] = useState(() => new Date());
  const [open, setOpen] = useState<GEvent | null>(null);
  const [creating, setCreating] = useState(false);
  const today = todayISO();

  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* storage unavailable */
    }
  };

  const days = useMemo(() => {
    const first = view === "month" ? startOfISOWeek(startOfMonth(anchor)) : startOfISOWeek(anchor);
    const n =
      view === "month" ? differenceInCalendarDays(endOfISOWeek(endOfMonth(anchor)), first) + 1 : 7;
    return Array.from({ length: n }, (_, i) => addDays(first, i));
  }, [view, anchor]);
  const start = days[0].toISOString();
  const end = addDays(days[days.length - 1], 1).toISOString();

  // month filter: a year back and a year ahead
  const months = useMemo(() => {
    const base = startOfMonth(new Date());
    return Array.from({ length: 25 }, (_, i) => addMonths(base, i - 12));
  }, []);

  const cals = useCalendars(connected);
  const events = useEvents(start, end, connected);
  const select = useSelectCalendars();

  const toggleCal = (id: string, on: boolean) => {
    const shown = (cals.data ?? []).filter((c) => c.shown).map((c) => c.id);
    select.mutate(on ? [...shown, id] : shown.filter((x) => x !== id));
  };
  const step = (dir: 1 | -1) =>
    setAnchor(view === "month" ? addMonths(anchor, dir) : addDays(anchor, 7 * dir));

  if (status.isPending) return <Skeleton className="h-96" />;
  const failure = cals.error ?? events.error;

  if (!connected) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Calendar" description="Your Google calendars inside LifeOS." />
        <EmptyState>
          {status.data?.configured ? (
            <div className="grid justify-items-center gap-3">
              <p>
                Connect Google Calendar to see your month here and add events (interviews, focus
                blocks).
              </p>
              <Button asChild>
                <a href={CALENDAR_CONNECT_URL}>Connect Google Calendar</a>
              </Button>
              <p className="text-xs">
                On the Google screen tick both Calendar checkboxes. Drive stays connected.
              </p>
            </div>
          ) : (
            "Google OAuth is not configured on the server (GOOGLE_CLIENT_ID / SECRET in .env)."
          )}
        </EmptyState>
      </div>
    );
  }

  const title =
    view === "month"
      ? format(anchor, "MMMM yyyy")
      : `${format(days[0], "MMM d")} – ${format(days[6], "MMM d, yyyy")}`;
  const isCurrent =
    view === "month"
      ? format(anchor, "yyyy-MM") === today.slice(0, 7)
      : iso(startOfISOWeek(anchor)) === iso(startOfISOWeek(new Date()));
  const eventsOn = (d: Date) => (events.data ?? []).filter((e) => onDay(e, d));

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Calendar"
        description={title}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              variant="outline"
              value={view}
              onValueChange={(v) => v && setView(v as View)}
            >
              <ToggleGroupItem value="month" className="px-3">
                Month
              </ToggleGroupItem>
              <ToggleGroupItem value="week" className="px-3">
                Week
              </ToggleGroupItem>
            </ToggleGroup>
            <Select
              value={format(anchor, "yyyy-MM")}
              onValueChange={(v) => {
                setAnchor(parseISO(`${v}-01`));
                setView("month");
              }}
            >
              <SelectTrigger className="w-44" aria-label="Month">
                <SelectValue>{format(anchor, "MMMM yyyy")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {months.map((m) => (
                  <SelectItem key={iso(m)} value={format(m, "yyyy-MM")}>
                    {format(m, "MMMM yyyy")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              aria-label={view === "month" ? "Previous month" : "Previous week"}
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button variant="outline" onClick={() => setAnchor(new Date())} disabled={isCurrent}>
              Today
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={view === "month" ? "Next month" : "Next week"}
              onClick={() => step(1)}
            >
              <ChevronRight />
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Calendars to show">
                  <Settings2 />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72">
                <p className="mb-3 text-sm font-medium">Calendars to show</p>
                <div className="grid gap-2">
                  {cals.isError ? (
                    <p className="text-xs text-muted-foreground">Unavailable</p>
                  ) : cals.isPending ? (
                    <Skeleton className="h-16" />
                  ) : (
                    cals.data?.map((c) => (
                      <label key={c.id} className="flex min-w-0 items-center gap-2 text-sm">
                        <Checkbox
                          checked={c.shown}
                          onCheckedChange={(v) => toggleCal(c.id, v === true)}
                          style={
                            c.shown
                              ? { background: c.color, borderColor: c.color }
                              : { borderColor: c.color }
                          }
                        />
                        <span className="truncate" title={c.name}>
                          {c.name}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
            <Button onClick={() => setCreating(true)} disabled={!cals.data}>
              <Plus /> Event
            </Button>
          </div>
        }
      />

      {failure && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
        >
          <span className="min-w-0 break-words">
            Couldn't load Google Calendar: {failure.message}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void Promise.all([cals.refetch(), events.refetch()])}
          >
            Retry
          </Button>
        </div>
      )}

      {events.isPending && !events.isError ? (
        <Skeleton className="h-[70vh]" />
      ) : view === "month" ? (
        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-[repeat(7,minmax(0,1fr))] gap-1.5">
            {WEEKDAYS_SHORT.map((w) => (
              <div key={w} className="px-2 text-xs font-medium text-muted-foreground">
                {w}
              </div>
            ))}
            {days.map((d) => {
              const list = eventsOn(d);
              const key = iso(d);
              const inMonth = isSameMonth(d, anchor);
              return (
                <section
                  key={key}
                  className={cn(
                    "flex min-h-36 min-w-0 flex-col gap-1 rounded-lg border p-1.5 lg:min-h-40",
                    !inMonth && "bg-muted/30 opacity-60",
                    key === today && "border-primary ring-1 ring-primary",
                  )}
                >
                  <button
                    type="button"
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full text-sm hover:bg-muted",
                      key === today &&
                        "bg-primary font-semibold text-primary-foreground hover:bg-primary",
                    )}
                    title="Open this week"
                    onClick={() => {
                      setAnchor(d);
                      setView("week");
                    }}
                  >
                    {format(d, "d")}
                  </button>
                  {list.slice(0, MAX_IN_CELL).map((e) => (
                    <EventChip key={`${e.calendar_id}/${e.id}`} e={e} onOpen={setOpen} compact />
                  ))}
                  {list.length > MAX_IN_CELL && (
                    <button
                      type="button"
                      className="px-1.5 text-left text-xs text-muted-foreground hover:underline"
                      onClick={() => {
                        setAnchor(d);
                        setView("week");
                      }}
                    >
                      +{list.length - MAX_IN_CELL} more
                    </button>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid gap-2 md:grid-cols-[repeat(7,minmax(0,1fr))]">
          {days.map((d) => {
            const list = eventsOn(d);
            const isToday = iso(d) === today;
            return (
              <section
                key={iso(d)}
                className={cn(
                  "flex min-h-40 min-w-0 flex-col gap-2 rounded-lg border p-2.5 md:min-h-[32rem]",
                  isToday && "border-primary ring-1 ring-primary",
                )}
              >
                <h2 className="flex items-baseline gap-1.5">
                  <span className="text-xs text-muted-foreground uppercase">
                    {format(d, "EEE")}
                  </span>
                  <span className={cn("text-2xl font-semibold", isToday && "text-primary")}>
                    {format(d, "d")}
                  </span>
                </h2>
                {list.length === 0 ? (
                  <span className="text-xs text-muted-foreground/60">No events</span>
                ) : (
                  list.map((e) => (
                    <EventChip key={`${e.calendar_id}/${e.id}`} e={e} onOpen={setOpen} />
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}

      <EventDialog event={open} calendars={cals.data ?? []} onClose={() => setOpen(null)} />
      {creating && cals.data && (
        <NewEventDialog
          open
          onOpenChange={setCreating}
          calendars={cals.data}
          defaultDay={isCurrent ? today : iso(view === "month" ? startOfMonth(anchor) : days[0])}
        />
      )}
    </div>
  );
}
