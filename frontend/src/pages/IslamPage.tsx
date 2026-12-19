import { useNavigate, useSearch } from "@tanstack/react-router";

import { useDhikrs, useHadiths, useRamadan, useReadings, useSavedAyahs } from "@/api/islam";
import { EmptyState, PageHeader, StatTile } from "@/components/common";
import { DhikrTab } from "@/components/islam/DhikrTab";
import { HadithTab } from "@/components/islam/HadithTab";
import { PrayerTimes } from "@/components/islam/PrayerTimes";
import { fmtPlace, stoppedAt } from "@/components/islam/quran";
import { QuranTab } from "@/components/islam/QuranTab";
import { currentPeriod, daysUntil } from "@/components/islam/ramadan";
import { RamadanTab } from "@/components/islam/RamadanTab";
import { ISLAM_TABS, type IslamTab } from "@/components/islam/tabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtDate, iso, monthISO } from "@/lib/dates";
import { useNow } from "@/lib/useNow";
import { tr } from "@/lib/i18n";

const LABELS: Record<IslamTab, string> = {
  dhikr: tr("Dhikr"),
  quran: tr("Quran"),
  ramadan: tr("Ramadan"),
  hadith: tr("Hadith"),
};

export function IslamPage() {
  const { tab = "dhikr" } = useSearch({ from: "/islam" });
  const navigate = useNavigate();
  const today = iso(useNow()); // rolls over at midnight while the page is open
  const dhikrs = useDhikrs(today);
  const readings = useReadings();
  const ramadan = useRamadan();
  const hadiths = useHadiths();
  const ayahs = useSavedAyahs();

  const period = ramadan.data && currentPeriod(ramadan.data.periods, today);
  const until = period && daysUntil(period, today);
  const month = monthISO(new Date(`${today}T00:00`));
  const read = (readings.data ?? [])
    .filter((r) => r.day.startsWith(month))
    .reduce((n, r) => n + r.ayahs, 0);
  const last = readings.data?.[0];
  const said = (dhikrs.data ?? []).reduce((n, d) => n + d.today, 0);
  const done = (dhikrs.data ?? []).filter((d) => d.today >= d.target).length;
  const failed = [dhikrs, readings, ramadan, hadiths, ayahs].some((x) => x.isError);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={tr("Islam")}
        description={tr("Prayer times, dhikr, Quran, Ramadan and hadiths.")}
      />
      {failed && (
        <EmptyState>
          {tr("Some of your data didn't load. Reload the page to try again.")}
        </EmptyState>
      )}

      <PrayerTimes />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={tr("Dhikr today")}
          value={dhikrs.data?.length ? `${done} / ${dhikrs.data.length}` : "—"}
          hint={dhikrs.data?.length ? tr("said: {0}", said) : tr("make your list")}
        />
        <StatTile
          label={tr("Quran, this month")}
          value={tr("{0} {0|ayah|ayahs}", read)}
          hint={last ? tr("stopped at {0}", fmtPlace(stoppedAt(last))) : tr("not started yet")}
        />
        <StatTile
          label={until !== undefined && until <= 0 ? tr("Ramadan") : tr("Until Ramadan")}
          value={
            until === undefined
              ? "—"
              : until > 0
                ? tr("{0} {0|day|days}", until)
                : tr("Day {0}", 1 - until)
          }
          hint={period && tr(until! > 0 ? "starts {0}" : "started {0}", fmtDate(period.start))}
        />
        <StatTile
          label={tr("Hadiths")}
          value={hadiths.data?.length ?? "—"}
          hint={hadiths.data && tr("{0} learned", hadiths.data.filter((h) => h.learned).length)}
        />
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) =>
          navigate({ to: "/islam", search: { tab: v as IslamTab }, replace: true })
        }
        className="gap-5"
      >
        <TabsList>
          {ISLAM_TABS.map((t) => (
            <TabsTrigger key={t} value={t} className="px-3">
              {LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="dhikr">
          <DhikrTab today={today} />
        </TabsContent>
        <TabsContent value="quran">
          <QuranTab today={today} />
        </TabsContent>
        <TabsContent value="ramadan">
          <RamadanTab today={today} />
        </TabsContent>
        <TabsContent value="hadith">
          <HadithTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
