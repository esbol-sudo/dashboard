import { Check, ChevronLeft, ChevronRight, Pencil, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { RamadanDay, RamadanPeriod } from "@/api/client";
import { useRamadan, useSaveRamadanDay, useSaveRamadanPeriod } from "@/api/islam";
import { FormFooter, Pill } from "@/components/formbits";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate, fmtDay, fmtDayLong } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { currentPeriod, dayOf, daysUntil, lastDay } from "./ramadan";
import { tr } from "@/lib/i18n";

export function RamadanTab({ today }: { today: string }) {
  const ramadan = useRamadan();
  const [picked, setPicked] = useState<number | null>(null); // Hijri year
  const [editing, setEditing] = useState<{ day: string; n: number } | "dates" | null>(null);

  if (!ramadan.data) return <Skeleton className="h-72 w-full" />;
  const { periods, diary } = ramadan.data;
  const p = periods.find((x) => x.year === picked) ?? currentPeriod(periods, today);
  const at = periods.indexOf(p);
  const until = daysUntil(p, today);
  const over = lastDay(p) < today;
  const byDay = new Map(diary.map((d) => [d.day, d]));
  const days = Array.from({ length: p.days }, (_, i) => ({ n: i + 1, day: dayOf(p, i + 1) }));
  const entries = days.map(({ n, day }) => ({ n, day, entry: byDay.get(day) }));
  const fasted = entries.filter((x) => x.entry?.fasted === true).length;
  const missed = entries.filter((x) => x.entry?.fasted === false).length;
  const taraweeh = entries.filter((x) => x.entry?.taraweeh).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-1">
        <Button
          size="icon"
          variant="ghost"
          aria-label={tr("Previous Ramadan")}
          disabled={at === 0}
          onClick={() => setPicked(periods[at - 1].year)}
        >
          <ChevronLeft />
        </Button>
        <span className="min-w-40 text-center font-medium">
          {tr("Ramadan {0} · {1}", p.year, p.start.slice(0, 4))}
        </span>
        <Button
          size="icon"
          variant="ghost"
          aria-label={tr("Next Ramadan")}
          disabled={at === periods.length - 1}
          onClick={() => setPicked(periods[at + 1].year)}
        >
          <ChevronRight />
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div>
            <div className="text-5xl font-semibold tabular-nums">
              {until > 0 ? until : over ? `${fasted}/${p.days}` : tr("Day {0}", 1 - until)}
            </div>
            <div className="mt-1 text-sm text-muted-foreground">
              {until > 0
                ? tr("{0|day|days} until Ramadan", until)
                : over
                  ? tr("days fasted")
                  : tr("of {0}", p.days)}
            </div>
          </div>
          <div className="min-w-0 flex-1 basis-56 text-sm">
            <div>
              {fmtDate(p.start)} – {fmtDate(lastDay(p))}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {p.adjusted
                ? tr("Dates set by you.")
                : tr("Expected dates: they can move by a day with the new moon.")}
            </div>
          </div>
          <Button variant="outline" onClick={() => setEditing("dates")}>
            <Pencil /> {tr("Dates")}
          </Button>
        </CardContent>
      </Card>

      {until <= 0 && (
        <p className="text-sm text-muted-foreground">
          {tr("Fasted {0} · missed {1} · taraweeh {2}", fasted, missed, taraweeh)}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{tr("Diary")}</h2>
        {until > 0 && (
          <p className="text-sm text-muted-foreground">
            {tr("Each day opens when it comes: mark the fast and write how it went.")}
          </p>
        )}
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-10">
          {entries.map(({ n, day, entry }) => (
            <button
              key={day}
              type="button"
              disabled={day > today}
              aria-label={tr("Day {0}, {1}{2}", n, fmtDay(day), fastLabel(entry))}
              onClick={() => setEditing({ day, n })}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl border bg-card py-2 text-xs text-muted-foreground transition-colors not-disabled:hover:bg-muted disabled:opacity-50",
                day === today && "ring-2 ring-primary",
              )}
            >
              <span className="text-base font-semibold text-foreground tabular-nums">{n}</span>
              {fmtDay(day)}
              <span className="flex h-4 items-center">
                {entry?.fasted === true && (
                  <Check className="size-4 text-[var(--series-aqua)]" aria-hidden />
                )}
                {entry?.fasted === false && <X className="size-4" aria-hidden />}
                {entry && entry.fasted === null && "·"}
              </span>
            </button>
          ))}
        </div>
        <ul className="flex flex-col gap-2">
          {entries
            .filter((x) => x.entry?.text)
            .reverse()
            .map(({ n, day, entry }) => (
              <li key={day}>
                <button
                  type="button"
                  className="w-full rounded-2xl border bg-card p-4 text-left text-sm hover:bg-muted/50"
                  onClick={() => setEditing({ day, n })}
                >
                  <span className="text-xs text-muted-foreground">
                    {tr("Day {0} · {1}", n, fmtDate(day))}
                  </span>
                  <span className="mt-1 block whitespace-pre-wrap">{entry!.text}</span>
                </button>
              </li>
            ))}
        </ul>
      </section>

      {editing === "dates" && <DatesDialog period={p} onClose={() => setEditing(null)} />}
      {editing && editing !== "dates" && (
        <DayDialog
          day={editing.day}
          n={editing.n}
          entry={byDay.get(editing.day)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

const fastLabel = (e?: RamadanDay) =>
  e?.fasted === true ? tr(", fasted") : e?.fasted === false ? tr(", not fasted") : "";

function DayDialog({
  day,
  n,
  entry,
  onClose,
}: {
  day: string;
  n: number;
  entry?: RamadanDay;
  onClose: () => void;
}) {
  const save = useSaveRamadanDay();
  const [fasted, setFasted] = useState<boolean | null>(entry?.fasted ?? null);
  const [taraweeh, setTaraweeh] = useState(entry?.taraweeh ?? false);
  const [text, setText] = useState(entry?.text ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ day, data: { fasted, taraweeh, text: text || null } }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{tr("Ramadan, day {0}", n)}</DialogTitle>
            <DialogDescription>{fmtDayLong(day)}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            <Pill active={fasted === true} onClick={() => setFasted(fasted === true ? null : true)}>
              <Check className="size-3.5" /> {tr("Fasted")}
            </Pill>
            <Pill
              active={fasted === false}
              onClick={() => setFasted(fasted === false ? null : false)}
            >
              <X className="size-3.5" /> {tr("Didn't fast")}
            </Pill>
          </div>
          <Label className="w-fit">
            <Checkbox checked={taraweeh} onCheckedChange={(v) => setTaraweeh(v === true)} />
            {tr("Prayed taraweeh")}
          </Label>
          <div className="grid gap-2">
            <Label htmlFor="rd-text">{tr("How was the day?")}</Label>
            <Textarea
              id="rd-text"
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <FormFooter submit={tr("Save")} disabled={save.isPending} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DatesDialog({ period, onClose }: { period: RamadanPeriod; onClose: () => void }) {
  const save = useSaveRamadanPeriod();
  const [start, setStart] = useState(period.start);
  const [days, setDays] = useState<29 | 30>(period.days === 30 ? 30 : 29);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ year: period.year, data: { start, days } }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{tr("Ramadan {0}: dates", period.year)}</DialogTitle>
            <DialogDescription>
              {tr(
                "Correct them once your muftiate announces the start. Diary entries stay on their dates.",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="rp-start">{tr("First day of fasting")}</Label>
            <Input
              id="rp-start"
              type="date"
              required
              className="w-44"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div className="flex gap-1.5">
            {([29, 30] as const).map((n) => (
              <Pill key={n} active={days === n} onClick={() => setDays(n)}>
                {tr("{0} days", n)}
              </Pill>
            ))}
          </div>
          <FormFooter submit={tr("Save")} disabled={save.isPending || !start} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
