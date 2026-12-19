import { BookMarked, BookOpen, ExternalLink, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { AyahStatus, QuranReading, SavedAyah } from "@/api/client";
import {
  useDeleteIslamItem,
  useReadings,
  useSaveAyah,
  useSavedAyahs,
  useSaveReading,
} from "@/api/islam";
import { EmptyState } from "@/components/common";
import { FormFooter, Pill } from "@/components/formbits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate } from "@/lib/dates";

import {
  AYAH_STATUS,
  ayahsIn,
  fmtPlace,
  isPlace,
  nextPlace,
  placeIndex,
  quranUrl,
  START,
  stoppedAt,
  surahName,
  TOTAL_AYAHS,
  type Place,
} from "./quran";
import { SURAHS } from "./surahs";
import { tr } from "@/lib/i18n";

const SHORT = 8;
const DIALOG = "max-h-[90svh] overflow-y-auto sm:max-w-lg";

type Editing = { what: "reading"; item?: QuranReading } | { what: "ayah"; item?: SavedAyah } | null;

export function QuranTab({ today }: { today: string }) {
  const readings = useReadings();
  const ayahs = useSavedAyahs();
  const [editing, setEditing] = useState<Editing>(null);
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<AyahStatus | null>(null);

  const list = readings.data ?? [];
  const last = list[0] && stoppedAt(list[0]);
  const index = last ? placeIndex(last) : 0;
  const percent = (index / TOTAL_AYAHS) * 100;
  const saved = (ayahs.data ?? []).filter((a) => !filter || a.status === filter);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <div className="text-sm text-muted-foreground">
              {last ? tr("I stopped at") : tr("Not started yet")}
            </div>
            <div className="mt-1 text-2xl font-semibold">
              {last ? (
                <a
                  href={quranUrl(last)}
                  target="_blank"
                  rel="noreferrer"
                  title={tr("Open on quran.com")}
                  className="inline-flex items-center gap-2 hover:text-primary"
                >
                  {fmtPlace(last)} <ExternalLink className="size-4 text-muted-foreground" />
                </a>
              ) : (
                tr("Log your first reading")
              )}
            </div>
            <Progress value={percent} className="mt-3" aria-label={tr("Position in the Quran")} />
            <div className="mt-1.5 text-xs text-muted-foreground tabular-nums">
              {tr("ayah {0} of {1} · {2}%", index, TOTAL_AYAHS, percent.toFixed(1))}
            </div>
          </div>
          <Button onClick={() => setEditing({ what: "reading" })}>
            <BookOpen /> {tr("Log reading")}
          </Button>
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{tr("Reading log")}</CardTitle>
          </CardHeader>
          <CardContent>
            {readings.data && !list.length && <EmptyState>{tr("Nothing logged yet.")}</EmptyState>}
            <ul className="divide-y">
              {(all ? list : list.slice(0, SHORT)).map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="w-full py-2.5 text-left text-sm hover:text-primary"
                    onClick={() => setEditing({ what: "reading", item: r })}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">
                        {fmtPlace({ surah: r.from_surah, ayah: r.from_ayah })} →{" "}
                        {r.from_surah === r.to_surah ? r.to_ayah : fmtPlace(stoppedAt(r))}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {tr("{0} {0|ayah|ayahs}", r.ayahs)}
                      </span>
                    </span>
                    <span className="block text-xs text-muted-foreground">{fmtDate(r.day)}</span>
                    {r.note && (
                      <span className="mt-1 block text-sm whitespace-pre-wrap text-muted-foreground">
                        {r.note}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            {list.length > SHORT && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll(!all)}>
                {all ? tr("Show less") : tr("Show all {0}", list.length)}
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{tr("Ayahs and notes")}</CardTitle>
            <CardAction>
              <Button
                size="icon"
                variant="ghost"
                aria-label={tr("Save an ayah")}
                onClick={() => setEditing({ what: "ayah" })}
              >
                <Plus />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {!!ayahs.data?.length && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                <Pill active={!filter} onClick={() => setFilter(null)}>
                  {tr("All")}
                </Pill>
                {(Object.keys(AYAH_STATUS) as AyahStatus[]).map((s) => (
                  <Pill
                    key={s}
                    active={filter === s}
                    onClick={() => setFilter(filter === s ? null : s)}
                  >
                    {AYAH_STATUS[s]} {ayahs.data.filter((a) => a.status === s).length}
                  </Pill>
                ))}
              </div>
            )}
            {ayahs.data && !saved.length && (
              <EmptyState>
                {filter ? tr("Nothing here.") : tr("Save an ayah to learn it or to keep a note.")}
              </EmptyState>
            )}
            <ul className="divide-y">
              {saved.map((a) => (
                <li key={a.id} className="flex items-start gap-2 py-2.5 text-sm">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left hover:text-primary"
                    onClick={() => setEditing({ what: "ayah", item: a })}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <BookMarked className="size-3.5 shrink-0 text-muted-foreground" />
                      {fmtPlace(a)}
                      <Badge
                        variant={a.status === "learning" ? "default" : "outline"}
                        className="ml-auto"
                      >
                        {AYAH_STATUS[a.status]}
                      </Badge>
                    </span>
                    {a.note && (
                      <span className="mt-1 block whitespace-pre-wrap text-muted-foreground">
                        {a.note}
                      </span>
                    )}
                  </button>
                  <a
                    href={quranUrl(a)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={tr("Open {0} on quran.com", fmtPlace(a))}
                    className="p-1 text-muted-foreground hover:text-foreground"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {editing?.what === "reading" && (
        <ReadingDialog
          reading={editing.item}
          start={last ? nextPlace(last) : START}
          today={today}
          onClose={() => setEditing(null)}
        />
      )}
      {editing?.what === "ayah" && (
        <AyahDialog item={editing.item} place={last ?? START} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

/** Surah and ayah; the ayah stays text so it can be cleared while typing. */
type Draft = { surah: number; ayah: string };
const draft = (p: Place): Draft => ({ surah: p.surah, ayah: String(p.ayah) });
const place = (d: Draft): Place => ({
  surah: d.surah,
  ayah: d.ayah.trim() ? Number(d.ayah) : NaN,
});

function PlaceField({
  id,
  label,
  value,
  onChange,
  autoFocus,
}: {
  id: string;
  label: string;
  value: Draft;
  onChange: (v: Draft) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
        <Select
          value={String(value.surah)}
          onValueChange={(v) => onChange({ surah: Number(v), ayah: "1" })}
        >
          <SelectTrigger className="w-full" aria-label={tr("{0}: surah", label)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SURAHS.map(([name], i) => (
              <SelectItem key={name} value={String(i + 1)}>
                {i + 1}. {surahName(i + 1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          id={id}
          aria-label={tr("{0}: ayah", label)}
          inputMode="numeric"
          autoFocus={autoFocus}
          value={value.ayah}
          aria-invalid={value.ayah !== "" && !isPlace(place(value))}
          placeholder={`1–${ayahsIn(value.surah)}`}
          onChange={(e) => onChange({ ...value, ayah: e.target.value })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {tr("{0} ayahs in this surah", ayahsIn(value.surah))}
      </p>
    </div>
  );
}

function ReadingDialog({
  reading,
  start,
  today,
  onClose,
}: {
  reading?: QuranReading;
  start: Place;
  today: string;
  onClose: () => void;
}) {
  const save = useSaveReading();
  const del = useDeleteIslamItem();
  const [day, setDay] = useState(reading?.day ?? today);
  const [from, setFrom] = useState<Draft>(
    draft(reading ? { surah: reading.from_surah, ayah: reading.from_ayah } : start),
  );
  const [to, setTo] = useState<Draft>(
    reading ? draft(stoppedAt(reading)) : { surah: start.surah, ayah: "" },
  );
  const [note, setNote] = useState(reading?.note ?? "");

  const a = place(from);
  const b = place(to);
  const ok = isPlace(a) && isPlace(b);
  const count = ok ? placeIndex(b) - placeIndex(a) + 1 : 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: reading?.id,
        data: {
          day,
          from_surah: a.surah,
          from_ayah: a.ayah,
          to_surah: b.surah,
          to_ayah: b.ayah,
          note: note || null,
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
            <DialogTitle>{reading ? tr("Edit reading") : tr("Log reading")}</DialogTitle>
            <DialogDescription>
              {tr("The next reading starts where this one stops.")}
            </DialogDescription>
          </DialogHeader>
          <PlaceField
            id="q-from"
            label={tr("From")}
            value={from}
            onChange={(v) => {
              setFrom(v);
              if (v.surah > to.surah) setTo({ surah: v.surah, ayah: "" });
            }}
          />
          <PlaceField id="q-to" label={tr("Stopped at")} value={to} onChange={setTo} autoFocus />
          {ok && (
            <p className="text-sm" aria-live="polite">
              {count > 0 ? tr("{0} {0|ayah|ayahs}", count) : tr("This ends before it starts.")}
            </p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="q-day">{tr("Date")}</Label>
            <Input
              id="q-day"
              type="date"
              required
              className="w-44"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="q-note">{tr("Notes")}</Label>
            <Textarea
              id="q-note"
              rows={3}
              value={note}
              placeholder={tr("Thoughts, questions, what to look up…")}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <FormFooter
            submit={reading ? tr("Save") : tr("Add")}
            disabled={save.isPending || count < 1 || !day}
            onDelete={
              reading &&
              (() => {
                if (confirm(tr("Delete this reading?")))
                  del.mutate({ what: "reading", id: reading.id }, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AyahDialog({
  item,
  place: initial,
  onClose,
}: {
  item?: SavedAyah;
  place: Place;
  onClose: () => void;
}) {
  const save = useSaveAyah();
  const del = useDeleteIslamItem();
  const [at, setAt] = useState<Draft>(draft(item ?? initial));
  const [status, setStatus] = useState<AyahStatus>(item?.status ?? "saved");
  const [note, setNote] = useState(item?.note ?? "");
  const p = place(at);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: item?.id, data: { ...p, status, note: note || null } },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={DIALOG}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{item ? tr("Edit ayah") : tr("Save an ayah")}</DialogTitle>
            <DialogDescription>{tr("To learn it, or to keep your note on it.")}</DialogDescription>
          </DialogHeader>
          <PlaceField id="a-place" label={tr("Ayah")} value={at} onChange={setAt} />
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(AYAH_STATUS) as AyahStatus[]).map((s) => (
              <Pill key={s} active={status === s} onClick={() => setStatus(s)}>
                {AYAH_STATUS[s]}
              </Pill>
            ))}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="a-note">{tr("Note")}</Label>
            <Textarea id="a-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <FormFooter
            submit={item ? tr("Save") : tr("Add")}
            disabled={save.isPending || !isPlace(p)}
            onDelete={
              item &&
              (() => {
                if (confirm(tr("Delete {0} and its note?", fmtPlace(item))))
                  del.mutate({ what: "ayah", id: item.id }, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
