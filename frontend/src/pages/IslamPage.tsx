import { useNavigate, useSearch } from "@tanstack/react-router";

import { useDhikrs, useHadiths, useRamadan, useReadings, useSavedAyahs } from "@/api/islam";
import { EmptyState, PageHeader, StatTile } from "@/components/common";
import { DhikrTab } from "@/components/islam/DhikrTab";
import { HadithTab } from "@/components/islam/HadithTab";
import { fmtPlace, stoppedAt } from "@/components/islam/quran";
import { QuranTab } from "@/components/islam/QuranTab";
import { currentPeriod, daysUntil } from "@/components/islam/ramadan";
import { RamadanTab } from "@/components/islam/RamadanTab";
import { ISLAM_TABS, type IslamTab } from "@/components/islam/tabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtDate, iso, monthISO } from "@/lib/dates";
import { useNow } from "@/lib/useNow";

const LABELS: Record<IslamTab, string> = {
  dhikr: "Dhikr",
  quran: "Quran",
  ramadan: "Ramadan",
  hadith: "Hadith",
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
      <PageHeader title="Islam" description="Dhikr, Quran, Ramadan and hadiths." />
      {failed && (
        <EmptyState>Some of your data didn't load. Reload the page to try again.</EmptyState>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Dhikr today"
          value={said}
          hint={dhikrs.data?.length ? `${done} of ${dhikrs.data.length} goals reached` : undefined}
        />
        <StatTile
          label="Quran, this month"
          value={`${read} ${read === 1 ? "ayah" : "ayahs"}`}
          hint={last ? `stopped at ${fmtPlace(stoppedAt(last))}` : "not started yet"}
        />
        <StatTile
          label={until !== undefined && until <= 0 ? "Ramadan" : "Until Ramadan"}
          value={
            until === undefined
              ? "—"
              : until > 0
                ? `${until} ${until === 1 ? "day" : "days"}`
                : `Day ${1 - until}`
          }
          hint={period && `${until! > 0 ? "starts" : "started"} ${fmtDate(period.start)}`}
        />
        <StatTile
          label="Hadiths"
          value={hadiths.data?.length ?? "—"}
          hint={hadiths.data && `${hadiths.data.filter((h) => h.learned).length} learned`}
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
