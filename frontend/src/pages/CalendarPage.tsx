import { addDays, format, isSameDay, parseISO, startOfISOWeek } from "date-fns";
import { ChevronLeft, ChevronRight, ExternalLink, MapPin, Plus, Trash2, Video } from "lucide-react";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { iso, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

const time = (s: string) => format(parseISO(s), "h:mm a");

/** Does the event touch this calendar day (local time)? All-day end dates are exclusive. */
function onDay(e: GEvent, day: Date): boolean {
  const d = iso(day);
  if (e.all_day) return e.start <= d && d < e.end;
  const s = parseISO(e.start);
  const en = parseISO(e.end);
  return isSameDay(s, day) || (s < day && en > day);
}

function EventChip({ e, onOpen }: { e: GEvent; onOpen: (e: GEvent) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(e)}
      className="w-full rounded-md border-l-4 bg-muted/50 px-2 py-1 text-left text-xs hover:bg-muted"
      style={{ borderLeftColor: e.color }}
    >
      {!e.all_day && <div className="text-muted-foreground tabular-nums">{time(e.start)}</div>}
      <div className="line-clamp-2 font-medium">{e.title}</div>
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
          {event.location && (
            <div className="flex items-center gap-2">
              <MapPin className="size-4" /> {event.location}
            </div>
          )}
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

export function CalendarPage() {
  const status = useGoogleStatus();
  const connected = !!status.data?.calendar;
  const [weekOffset, setWeekOffset] = useState(0);
  const [open, setOpen] = useState<GEvent | null>(null);
  const [creating, setCreating] = useState(false);

  const monday = useMemo(() => addDays(startOfISOWeek(new Date()), 7 * weekOffset), [weekOffset]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const start = monday.toISOString();
  const end = addDays(monday, 7).toISOString();

  const cals = useCalendars(connected);
  const events = useEvents(start, end, connected);
  const select = useSelectCalendars();
  const today = todayISO();

  const toggleCal = (id: string, on: boolean) => {
    const shown = (cals.data ?? []).filter((c) => c.shown).map((c) => c.id);
    select.mutate(on ? [...shown, id] : shown.filter((x) => x !== id));
  };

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
                Connect Google Calendar to see your week here and add events (interviews, focus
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

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Calendar"
        description={`${format(days[0], "MMM d")} – ${format(days[6], "MMM d, yyyy")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous week"
              onClick={() => setWeekOffset(weekOffset - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button variant="outline" onClick={() => setWeekOffset(0)} disabled={weekOffset === 0}>
              Today
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next week"
              onClick={() => setWeekOffset(weekOffset + 1)}
            >
              <ChevronRight />
            </Button>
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

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-sm">Calendars</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {cals.isError ? (
              <p className="text-xs text-muted-foreground">Unavailable</p>
            ) : cals.isPending ? (
              <Skeleton className="h-24" />
            ) : (
              cals.data?.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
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
          </CardContent>
        </Card>

        {events.isPending && !events.isError ? (
          <Skeleton className="h-96" />
        ) : (
          <div className="grid gap-2 md:grid-cols-7">
            {days.map((d) => {
              const list = (events.data ?? []).filter((e) => onDay(e, d));
              const isToday = iso(d) === today;
              return (
                <section
                  key={iso(d)}
                  className={cn(
                    "grid min-h-32 content-start gap-1.5 rounded-lg border p-2",
                    isToday && "border-primary",
                  )}
                >
                  <h2
                    className={cn(
                      "text-xs text-muted-foreground",
                      isToday && "font-semibold text-foreground",
                    )}
                  >
                    {format(d, "EEE d")}
                  </h2>
                  {list.length === 0 ? (
                    <span className="text-xs text-muted-foreground/60">—</span>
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
      </div>

      <EventDialog event={open} calendars={cals.data ?? []} onClose={() => setOpen(null)} />
      {creating && cals.data && (
        <NewEventDialog
          open
          onOpenChange={setCreating}
          calendars={cals.data}
          defaultDay={weekOffset === 0 ? today : iso(monday)}
        />
      )}
    </div>
  );
}
