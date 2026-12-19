import { MapPin } from "lucide-react";
import { useState } from "react";

import type { PrayerDay } from "@/api/client";
import { usePrayerCities, usePrayerTimes, useSetPrayerPlace } from "@/api/islam";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { tr } from "@/lib/i18n";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";

const TIMES = [
  { id: "fajr", label: tr("Fajr") },
  { id: "sunrise", label: tr("Sunrise") },
  { id: "dhuhr", label: tr("Dhuhr") },
  { id: "asr", label: tr("Asr") },
  { id: "maghrib", label: tr("Maghrib") },
  { id: "isha", label: tr("Isha") },
] as const;
const PRAYERS = TIMES.filter((t) => t.id !== "sunrise");

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const cityName = (title: string) => title.replace(/ қаласы$/, "");

function nextPrayer(today: PrayerDay, tomorrow: PrayerDay, now: number) {
  const p = PRAYERS.find((t) => minutes(today[t.id]) > now);
  return p
    ? { ...p, left: minutes(today[p.id]) - now }
    : { ...PRAYERS[0], left: 24 * 60 - now + minutes(tomorrow.fajr) };
}

export function PrayerTimes() {
  // all of Kazakhstan is UTC+5, whatever the device's clock is set to
  const there = new Date(useNow(10_000).getTime() + 5 * 3_600_000).toISOString();
  const times = usePrayerTimes(there.slice(0, 10));
  const [choosing, setChoosing] = useState(false);

  if (times.isPending) return <Skeleton className="h-36 w-full rounded-2xl" />;

  const next =
    times.data && nextPrayer(times.data.today, times.data.tomorrow, minutes(there.slice(11, 16)));
  return (
    <section className="rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="font-semibold">{tr("Prayer times")}</h2>
        {next && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {next.left >= 60
              ? tr("{0} in {1}h {2}m", next.label, Math.floor(next.left / 60), next.left % 60)
              : tr("{0} in {1} min", next.label, next.left)}
          </span>
        )}
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          title={tr("Choose a city")}
          onClick={() => setChoosing(true)}
        >
          <MapPin /> {times.data ? cityName(times.data.place.title) : tr("Choose a city")}
        </Button>
      </div>

      {times.data ? (
        <>
          <dl className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {TIMES.map((t) => (
              <div
                key={t.id}
                className={cn(
                  "rounded-xl border px-2 py-2 text-center",
                  t.id === next?.id && "border-primary bg-primary/10",
                  t.id === "sunrise" && "border-dashed text-muted-foreground",
                )}
              >
                <dt className="text-xs text-muted-foreground">{t.label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{times.data.today[t.id]}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            {tr("Official timetable of the Muslim Board of Kazakhstan, Hanafi school.")}
          </p>
        </>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          {tr("Prayer times didn't load. Check the internet and try again.")}
          <Button variant="outline" size="sm" onClick={() => void times.refetch()}>
            {tr("Try again")}
          </Button>
        </div>
      )}

      {choosing && <CityDialog onClose={() => setChoosing(false)} />}
    </section>
  );
}

function CityDialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const cities = usePrayerCities(text.trim());
  const save = useSetPrayerPlace();

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr("Choose a city")}</DialogTitle>
          <DialogDescription>
            {tr("The names are in Kazakh, but you can search in Russian too.")}
          </DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          maxLength={60}
          aria-label={tr("City, town or village in Kazakhstan")}
          placeholder={tr("City, town or village in Kazakhstan")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="max-h-72 min-h-24 overflow-y-auto" aria-live="polite">
          {cities.isLoading && <Skeleton className="h-10 w-full" />}
          {cities.isError && (
            <p className="text-sm text-muted-foreground">
              {tr("The list of cities didn't load. Try again later.")}
            </p>
          )}
          {cities.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">{tr("Nothing found.")}</p>
          )}
          {cities.data?.map((c) => (
            <button
              key={`${c.lat}/${c.lng}/${c.title}`}
              type="button"
              disabled={save.isPending}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
              onClick={() => save.mutate(c, { onSuccess: onClose })}
            >
              {c.title}
              {c.region && <span className="block text-xs text-muted-foreground">{c.region}</span>}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
