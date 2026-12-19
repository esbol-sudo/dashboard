import { Check, Download } from "lucide-react";
import { addDays } from "date-fns";

import type { Dhikr, DhikrDay } from "@/api/client";
import { useDhikrHistory } from "@/api/islam";
import { Button } from "@/components/ui/button";
import { dateRange, fmtDay, fromISO, iso, WEEKDAYS_SHORT } from "@/lib/dates";
import { tr, trData } from "@/lib/i18n";

const key = (id: number, day: string) => `${id}/${day}`;
const reached = (c?: DhikrDay) => !!c && c.count >= c.target;

/** One row per day since the first entry, one column per dhikr. Opens in Excel as is. */
function toCsv(dhikrs: Dhikr[], byDay: Map<string, DhikrDay>, days: string[]) {
  const cell = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = [
    [tr("Day"), ...dhikrs.map((d) => `${trData(d.title)} (${d.target})`), tr("Goals reached")],
    ...days.map((day) => {
      const counts = dhikrs.map((d) => byDay.get(key(d.id, day)));
      return [day, ...counts.map((c) => c?.count ?? 0), counts.filter(reached).length];
    }),
  ];
  return "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

export function DhikrHistory({ dhikrs, today }: { dhikrs: Dhikr[]; today: string }) {
  const history = useDhikrHistory();
  const rows = history.data ?? [];
  const byDay = new Map(rows.map((r) => [key(r.dhikr_id, r.day), r]));
  const ago = (n: number) => iso(addDays(fromISO(today), -n));
  const week = dateRange(ago(6), today);
  const month = ago(29);

  const download = () => {
    const csv = toCsv(dhikrs, byDay, dateRange(rows[0].day, today));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `dhikr-${today}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="mt-2 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{tr("History")}</h2>
        <Button variant="outline" size="sm" disabled={!rows.length} onClick={download}>
          <Download /> {tr("Download for Excel")}
        </Button>
      </div>
      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full text-sm tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="p-3 text-left font-normal">{tr("Dhikr")}</th>
              {week.map((day) => (
                <th key={day} className="px-1.5 py-3 text-center font-normal" title={fmtDay(day)}>
                  {WEEKDAYS_SHORT[(fromISO(day).getDay() + 6) % 7]}
                  <span className="block">{Number(day.slice(8))}</span>
                </th>
              ))}
              <th className="p-3 text-right font-normal">{tr("30 days")}</th>
            </tr>
          </thead>
          <tbody>
            {dhikrs.map((d) => (
              <tr key={d.id} className="border-t">
                <th className="min-w-28 p-3 text-left font-medium break-words">
                  {trData(d.title)}
                </th>
                {week.map((day) => {
                  const c = byDay.get(key(d.id, day));
                  return (
                    <td key={day} className="px-1.5 text-center text-xs text-muted-foreground">
                      {reached(c) ? (
                        <Check
                          className="mx-auto size-4 text-[var(--series-aqua)]"
                          aria-label={tr("Goal reached")}
                        />
                      ) : (
                        (c?.count ?? "·")
                      )}
                    </td>
                  );
                })}
                <td className="p-3 text-right">
                  {
                    rows.filter(
                      (r) => r.dhikr_id === d.id && r.day >= month && r.day <= today && reached(r),
                    ).length
                  }
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
