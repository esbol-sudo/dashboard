import { addDays, differenceInCalendarDays, parseISO } from "date-fns";
import { CalendarClock, ExternalLink, Lock, MapPin, Trash2, Video } from "lucide-react";
import { useState, type FormEvent } from "react";

import {
  calColor,
  LIFEOS_CAL,
  useCreateEvent,
  useDeleteEvent,
  useUpdateEvent,
} from "@/api/calendar";
import type { GCalendar, GEvent, GEventIn } from "@/api/client";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { iso } from "@/lib/dates";

import { fmtRange, host, isUrl } from "./eventUtils";
import { format, tr } from "@/lib/i18n";

export type Draft =
  { mode: "new"; start: Date; end: Date; allDay: boolean } | { mode: "edit"; event: GEvent };

const hm = (d: Date) => format(d, "HH:mm");

function initial(draft: Draft) {
  if (draft.mode === "new") {
    return {
      title: "",
      allDay: draft.allDay,
      startDay: iso(draft.start),
      endDay: iso(draft.end),
      from: hm(draft.start),
      to: hm(draft.end),
      location: "",
      description: "",
      color: "violet",
    };
  }
  const e = draft.event;
  const s = parseISO(e.start);
  const en = parseISO(e.end);
  return {
    title: e.title,
    allDay: e.all_day,
    startDay: iso(s),
    endDay: iso(e.all_day ? addDays(en, -1) : en),
    from: e.all_day ? "09:00" : hm(s),
    to: e.all_day ? "10:00" : hm(en),
    location: e.location ?? "",
    description: e.description ?? "",
    color: e.calendar_id === LIFEOS_CAL && !e.color.startsWith("#") ? e.color : "violet",
  };
}

function ReadOnly({ event, calendar }: { event: GEvent; calendar?: GCalendar }) {
  const s = parseISO(event.start);
  const en = parseISO(event.end);
  return (
    <div className="grid gap-3 text-sm">
      <div className="flex items-center gap-2 text-muted-foreground">
        <CalendarClock className="size-4" />
        {event.all_day
          ? tr("{0} · all day", format(s, "EEE, MMM d"))
          : `${format(s, "EEE, MMM d")} · ${fmtRange(s, en)}`}
      </div>
      {calendar && (
        <div className="flex items-center gap-2">
          <span className="size-3 rounded-full" style={{ background: calColor(calendar.color) }} />
          {calendar.name}
          <Lock className="size-3.5 text-muted-foreground" aria-label={tr("read-only")} />
        </div>
      )}
      {event.location && (
        <div className="flex min-w-0 items-center gap-2">
          <MapPin className="size-4 shrink-0" />
          <span className="break-words">{event.location}</span>
        </div>
      )}
      {event.description && (
        <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-muted-foreground">
          {event.description}
        </p>
      )}
    </div>
  );
}

export function EventDialog({
  draft,
  calendars,
  onClose,
}: {
  draft: Draft;
  calendars: GCalendar[];
  onClose: () => void;
}) {
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const del = useDeleteEvent();
  const editing = draft.mode === "edit" ? draft.event : null;
  const writable = calendars.filter(
    (c) => (c.writable && c.shown) || c.id === editing?.calendar_id,
  );
  const defaultCal =
    editing?.calendar_id ??
    writable.find((c) => c.google && c.primary)?.id ??
    writable[0]?.id ??
    LIFEOS_CAL;
  const [calId, setCalId] = useState(defaultCal);
  const [f, setF] = useState(() => initial(draft));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const cal = calendars.find((c) => c.id === (editing?.calendar_id ?? calId));
  if (editing && !editing.editable) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing.title}</DialogTitle>
            <DialogDescription>{tr("From a read-only calendar")}</DialogDescription>
          </DialogHeader>
          <ReadOnly event={editing} calendar={cal} />
          <DialogFooter>
            {editing.url && (
              <Button asChild variant="outline">
                <a href={editing.url} target="_blank" rel="noreferrer">
                  {tr("Open in Google")} <ExternalLink />
                </a>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const shiftStartDay = (v: string) => {
    // keep the event's length in days when the start date moves
    const span = differenceInCalendarDays(parseISO(f.endDay), parseISO(f.startDay));
    setF((p) => ({ ...p, startDay: v, endDay: v ? iso(addDays(parseISO(v), span)) : p.endDay }));
  };

  const start = new Date(`${f.startDay}T${f.from}`);
  const end = new Date(`${f.endDay}T${f.to}`);
  const invalid = f.allDay ? f.endDay < f.startDay : !(end > start);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (invalid) return;
    const timing = f.allDay
      ? { all_day: true, start_date: f.startDay, end_date: f.endDay, start: null, end: null }
      : {
          all_day: false,
          start: start.toISOString(),
          end: end.toISOString(),
          start_date: null,
          end_date: null,
        };
    const common = {
      title: f.title.trim(),
      location: f.location.trim() || null,
      description: f.description.trim() || null,
      color: calId === LIFEOS_CAL ? f.color : null,
    };
    if (editing) {
      update.mutate(
        { id: editing.id, patch: { ...common, ...timing, calendar_id: calId } },
        { onSuccess: onClose },
      );
    } else {
      const body: GEventIn = { ...common, ...timing, calendar_id: calId };
      create.mutate(body, { onSuccess: onClose });
    }
  };

  const busy = create.isPending || update.isPending;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{editing ? tr("Edit event") : tr("New event")}</DialogTitle>
            <DialogDescription>
              {calId === LIFEOS_CAL
                ? tr("Stays in LifeOS only.")
                : tr("Saved in LifeOS and synced to Google Calendar.")}
            </DialogDescription>
          </DialogHeader>

          <Input
            autoFocus
            required
            maxLength={300}
            value={f.title}
            placeholder={tr("Add title")}
            aria-label={tr("Title")}
            className="h-11 text-base font-medium"
            onChange={(e) => set("title", e.target.value)}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Select value={calId} onValueChange={setCalId}>
              <SelectTrigger className="min-w-48" aria-label={tr("Calendar")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {writable.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    <span
                      className="size-2.5 rounded-full"
                      style={{ background: calColor(c.color) }}
                    />
                    {c.name}
                    {c.google && <span className="text-xs text-muted-foreground">Google</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.allDay} onCheckedChange={(v) => set("allDay", v)} />{" "}
              {tr("All day")}
            </label>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2.5">
            <div className="grid gap-1.5">
              <Label htmlFor="ev-sd" className="text-xs text-muted-foreground">
                {tr("Starts")}
              </Label>
              <Input
                id="ev-sd"
                type="date"
                required
                value={f.startDay}
                onChange={(e) => shiftStartDay(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <span className="text-xs text-transparent select-none">{tr("time")}</span>
              <Input
                type="time"
                step={300}
                aria-label={tr("Start time")}
                required={!f.allDay}
                disabled={f.allDay}
                value={f.from}
                className="w-32"
                onChange={(e) => set("from", e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ev-ed" className="text-xs text-muted-foreground">
                {tr("Ends")}
              </Label>
              <Input
                id="ev-ed"
                type="date"
                required
                min={f.startDay}
                value={f.endDay}
                onChange={(e) => set("endDay", e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <span className="text-xs text-transparent select-none">{tr("time")}</span>
              <Input
                type="time"
                step={300}
                aria-label={tr("End time")}
                required={!f.allDay}
                disabled={f.allDay}
                value={f.to}
                className="w-32"
                onChange={(e) => set("to", e.target.value)}
              />
            </div>
          </div>
          {invalid && (
            <p className="-mt-2 text-xs text-destructive">{tr("The end is before the start.")}</p>
          )}

          <div className="relative">
            {f.location && isUrl(f.location) ? (
              <Video className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            ) : (
              <MapPin className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            )}
            <Input
              maxLength={1000}
              value={f.location}
              placeholder={tr("Location or meeting link")}
              aria-label={tr("Location")}
              className="pl-9"
              onChange={(e) => set("location", e.target.value)}
            />
          </div>
          <Textarea
            rows={3}
            value={f.description}
            placeholder={tr("Notes")}
            aria-label={tr("Notes")}
            onChange={(e) => set("description", e.target.value)}
          />
          {calId === LIFEOS_CAL && (
            <ColorPicker value={f.color} onChange={(c) => set("color", c)} />
          )}

          {editing?.meet_url && (
            <a
              className="flex items-center gap-2 text-sm text-primary hover:underline"
              href={editing.meet_url}
              target="_blank"
              rel="noreferrer"
            >
              <Video className="size-4" /> {tr("Join video call")}
            </a>
          )}
          {editing?.location && isUrl(editing.location) && (
            <a
              className="flex items-center gap-2 text-sm text-primary hover:underline"
              href={editing.location.trim()}
              target="_blank"
              rel="noreferrer"
            >
              <Video className="size-4" /> {tr("Join on {0}", host(editing.location))}
            </a>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            <div className="flex gap-2">
              {editing && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={del.isPending}
                  onClick={() => {
                    if (confirm(tr("Delete “{0}”?", editing.title))) {
                      del.mutate(editing.id);
                      onClose();
                    }
                  }}
                >
                  <Trash2 /> {tr("Delete")}
                </Button>
              )}
              {editing?.url && (
                <Button asChild type="button" variant="ghost">
                  <a href={editing.url} target="_blank" rel="noreferrer">
                    Google <ExternalLink />
                  </a>
                </Button>
              )}
            </div>
            <Button type="submit" disabled={busy || invalid || !f.title.trim()}>
              {editing ? tr("Save") : tr("Create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
