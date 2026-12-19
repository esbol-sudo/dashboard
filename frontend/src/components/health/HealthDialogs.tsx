import { useState, type FormEvent } from "react";

import type { HealthRecord, HealthRecordKind, WeightEntry, Workout } from "@/api/client";
import { useDeleteHealthItem, useSaveRecord, useSaveWeight, useSaveWorkout } from "@/api/health";
import { FormFooter, Pill } from "@/components/formbits";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { todayISO } from "@/lib/dates";

import { FilePicker } from "./Files";
import { ACTIVITIES, RECORD_KINDS, recordKind } from "./kinds";
import { canonical, tr, trData } from "@/lib/i18n";

const num = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(",", ".")));
const positive = (n: number | null) => n !== null && n > 0;

const DIALOG = "max-h-[90svh] overflow-y-auto sm:max-w-lg";

// ------------------------------------------------------------------ weight

export function WeightDialog({
  entries,
  day: initialDay,
  onClose,
}: {
  entries: WeightEntry[];
  day?: string;
  onClose: () => void;
}) {
  const [day, setDay] = useState(initialDay ?? todayISO());
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={DIALOG}>
        <WeightForm
          key={day} // another day loads what's already logged there
          day={day}
          onDay={setDay}
          entry={entries.find((e) => e.day === day)}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}

function WeightForm({
  day,
  onDay,
  entry,
  onClose,
}: {
  day: string;
  onDay: (day: string) => void;
  entry?: WeightEntry;
  onClose: () => void;
}) {
  const save = useSaveWeight();
  const del = useDeleteHealthItem();
  const [weight, setWeight] = useState(entry ? String(entry.weight_kg) : "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const kg = num(weight);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { day, data: { weight_kg: kg!, note: note || null }, files },
      { onSuccess: onClose },
    );
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{entry ? tr("Edit weight") : tr("Log weight")}</DialogTitle>
        <DialogDescription>
          {tr("One entry per day, with progress photos if you like.")}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="w-kg">{tr("Weight, kg")}</Label>
          <Input
            id="w-kg"
            autoFocus
            required
            inputMode="decimal"
            placeholder="80.5"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="w-day">{tr("Date")}</Label>
          <Input
            id="w-day"
            type="date"
            required
            value={day}
            onChange={(e) => e.target.value && onDay(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="w-note">{tr("Note")}</Label>
        <Textarea id="w-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <FilePicker
        saved={entry?.files ?? []}
        picked={files}
        onPick={setFiles}
        accept="image/*"
        label={tr("Add photo")}
      />
      <FormFooter
        submit={save.isPending ? tr("Saving…") : tr("Save")}
        disabled={save.isPending || !positive(kg)}
        onDelete={
          entry &&
          (() => {
            if (confirm(tr("Delete this weight entry and its photos?")))
              del.mutate({ what: "weight", id: entry.id }, { onSuccess: onClose });
          })
        }
      />
    </form>
  );
}

// ------------------------------------------------------------------ workout

export function WorkoutDialog({ workout, onClose }: { workout?: Workout; onClose: () => void }) {
  const save = useSaveWorkout();
  const del = useDeleteHealthItem();
  const [f, setF] = useState({
    activity: trData(workout?.activity ?? ""),
    day: workout?.day ?? todayISO(),
    minutes: workout?.minutes ? String(workout.minutes) : "",
    distance: workout?.distance_km ? String(workout.distance_km) : "",
    note: workout?.note ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setF((x) => ({ ...x, [k]: value }));
  };
  const minutes = num(f.minutes);
  const distance = num(f.distance);
  const valid =
    f.activity.trim() &&
    f.day &&
    (minutes === null || (Number.isInteger(minutes) && minutes > 0)) &&
    (distance === null || distance > 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: workout?.id,
        data: {
          activity: canonical(f.activity.trim()),
          day: f.day,
          minutes,
          distance_km: distance,
          note: f.note || null,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={DIALOG}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{workout ? tr("Edit workout") : tr("New workout")}</DialogTitle>
            <DialogDescription>{tr("What you did and for how long.")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="wo-act">{tr("Activity")}</Label>
            <Input
              id="wo-act"
              required
              maxLength={60}
              value={f.activity}
              placeholder={tr("Gym")}
              onChange={set("activity")}
            />
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITIES.map((a) => (
                <Pill
                  key={a}
                  active={canonical(f.activity) === a}
                  onClick={() => setF((x) => ({ ...x, activity: trData(a) }))}
                >
                  {trData(a)}
                </Pill>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="wo-day">{tr("Date")}</Label>
              <Input id="wo-day" type="date" required value={f.day} onChange={set("day")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="wo-min">{tr("Minutes")}</Label>
              <Input id="wo-min" inputMode="numeric" value={f.minutes} onChange={set("minutes")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="wo-km">{tr("Distance, km")}</Label>
              <Input id="wo-km" inputMode="decimal" value={f.distance} onChange={set("distance")} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="wo-note">{tr("Note")}</Label>
            <Textarea id="wo-note" rows={2} value={f.note} onChange={set("note")} />
          </div>
          <FormFooter
            submit={workout ? tr("Save") : tr("Add")}
            disabled={save.isPending || !valid}
            onDelete={
              workout &&
              (() => {
                if (confirm(tr("Delete this workout?")))
                  del.mutate({ what: "workout", id: workout.id }, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ complaint, illness, test…

export function RecordDialog({ record, onClose }: { record?: HealthRecord; onClose: () => void }) {
  const save = useSaveRecord();
  const del = useDeleteHealthItem();
  const [kind, setKind] = useState<HealthRecordKind>(record?.kind ?? "complaint");
  const [title, setTitle] = useState(record?.title ?? "");
  const [day, setDay] = useState(record?.day ?? todayISO());
  const [resolved, setResolved] = useState(record?.resolved_on ?? "");
  const [notes, setNotes] = useState(record?.notes ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const k = recordKind(kind);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: record?.id,
        data: {
          kind,
          title: title.trim(),
          day,
          resolved_on: (k.ends && resolved) || null,
          notes: notes || null,
        },
        files,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={DIALOG}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{record ? tr("Edit health record") : tr("New health record")}</DialogTitle>
            <DialogDescription>
              {tr("Complaints, illnesses, test results. Attach photos, PDFs or any other file.")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {RECORD_KINDS.map((x) => (
              <Pill key={x.value} active={kind === x.value} onClick={() => setKind(x.value)}>
                <x.icon className="size-3.5" /> {x.label}
              </Pill>
            ))}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="h-title">{tr("Title")}</Label>
            <Input
              id="h-title"
              required
              autoFocus={!record}
              maxLength={300}
              value={title}
              placeholder={k.placeholder}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="h-day">{k.ends ? tr("Started") : tr("Date")}</Label>
              <Input
                id="h-day"
                type="date"
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </div>
            {k.ends && (
              <div className="grid gap-2">
                <Label htmlFor="h-end">{tr("Resolved (empty = ongoing)")}</Label>
                <Input
                  id="h-end"
                  type="date"
                  min={day}
                  value={resolved}
                  onChange={(e) => setResolved(e.target.value)}
                />
              </div>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="h-notes">{tr("Notes")}</Label>
            <Textarea
              id="h-notes"
              rows={4}
              value={notes}
              placeholder={tr("Symptoms, treatment, what the doctor said…")}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <FilePicker
            saved={record?.files ?? []}
            picked={files}
            onPick={setFiles}
            label={tr("Attach files")}
          />
          <FormFooter
            submit={save.isPending ? tr("Saving…") : record ? tr("Save") : tr("Add")}
            disabled={save.isPending || !title.trim() || !day}
            onDelete={
              record &&
              (() => {
                if (confirm(tr("Delete “{0}” and its files?", record.title)))
                  del.mutate({ what: "record", id: record.id }, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
