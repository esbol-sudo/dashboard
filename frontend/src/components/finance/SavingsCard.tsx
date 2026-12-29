import { Plus } from "lucide-react";
import { useState } from "react";

import type { Currency, Savings } from "@/api/client";

import { useSavings } from "@/api/finance";
import { EmptyState } from "@/components/common";
import { SavingsDialog, SavingsMoveDialog } from "@/components/finance/SavingsDialogs";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMonth } from "@/lib/dates";
import { CURRENCIES, fmtMoney } from "@/lib/money";
import { tr } from "@/lib/i18n";

/** New deposits are in dollars unless you pick another currency. */
const DEFAULT: Currency = "USD";

const GREEN = "var(--series-green)";

type Open = { what: "edit"; item?: Savings } | { what: "move"; item: Savings } | null;

/** Deposits and other savings: how many, how much in each, how much in all. */
export function SavingsCard({ month }: { month: string }) {
  const savings = useSavings();
  const [open, setOpen] = useState<Open>(null);
  const list = savings.data ?? [];
  // amounts in different currencies are never added together
  const totals = CURRENCIES.map((c) => {
    const of = list.filter((a) => a.currency === c.value);
    return {
      currency: c.value,
      count: of.length,
      total: of.reduce((s, a) => s + a.balance, 0),
      inMonth: of
        .flatMap((a) => a.entries)
        .filter((e) => e.day.startsWith(month))
        .reduce((s, e) => s + e.amount, 0),
    };
  })
    .filter((t) => t.count)
    .sort((a, b) => (a.currency === DEFAULT ? -1 : b.currency === DEFAULT ? 1 : 0));
  const current = open && list.find((a) => a.id === open.item?.id);

  return (
    <Card
      style={
        list.length
          ? { borderColor: `color-mix(in oklab, ${GREEN} 35%, var(--border))` }
          : undefined
      }
    >
      <CardHeader>
        <CardTitle>{tr("Savings")}</CardTitle>
        <CardAction>
          <Button
            size="icon"
            variant="ghost"
            aria-label={tr("Add a deposit")}
            onClick={() => setOpen({ what: "edit" })}
          >
            <Plus />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {savings.isPending && <Skeleton className="h-24 w-full" />}
        {savings.isError && <EmptyState>{tr("Couldn't load your savings.")}</EmptyState>}
        {savings.data && !list.length && (
          <EmptyState>
            {tr("Add your deposits to see how much you have saved.")}
            <div className="mt-3">
              <Button size="sm" variant="secondary" onClick={() => setOpen({ what: "edit" })}>
                <Plus /> {tr("Add a deposit")}
              </Button>
            </div>
          </EmptyState>
        )}
        {list.length > 0 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <div>
                <div className="text-xs text-muted-foreground">{tr("Saved in all")}</div>
                {totals.map((t, i) => (
                  <div
                    key={t.currency}
                    className={
                      i ? "font-medium tabular-nums" : "text-2xl font-semibold tabular-nums"
                    }
                    style={{ color: GREEN }}
                  >
                    {fmtMoney(t.total, t.currency)}
                  </div>
                ))}
              </div>
              <div className="flex gap-6 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">{tr("Deposits")}</div>
                  <div className="font-medium tabular-nums">{list.length}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{fmtMonth(month)}</div>
                  {totals.map((t) => (
                    <div key={t.currency} className="font-medium tabular-nums">
                      {t.inMonth > 0 ? "+" : t.inMonth < 0 ? "−" : ""}
                      {fmtMoney(Math.abs(t.inMonth), t.currency)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <ul className="divide-y border-t">
              {list.map((a) => {
                const money = (v: number) => fmtMoney(v, a.currency);
                const share = a.target ? Math.min(a.balance / a.target, 1) : null;
                const meta = [
                  a.bank,
                  a.rate != null && tr("{0}% a year", a.rate.toLocaleString()),
                  a.target && tr("goal {0}", money(a.target)),
                ].filter(Boolean);
                return (
                  <li key={a.id} className="flex items-center gap-2 py-2.5 text-sm">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left hover:text-primary"
                      aria-label={tr("Edit {0}", a.title)}
                      onClick={() => setOpen({ what: "edit", item: a })}
                    >
                      <div className="flex justify-between gap-3">
                        <span className="truncate font-medium">{a.title}</span>
                        <span
                          className="shrink-0 font-medium tabular-nums"
                          style={{ color: GREEN }}
                        >
                          {money(a.balance)}
                        </span>
                      </div>
                      {meta.length > 0 && (
                        <div className="flex justify-between gap-3 text-xs text-muted-foreground">
                          <span className="truncate">{meta.join(" · ")}</span>
                          {share !== null && (
                            <span className="shrink-0 tabular-nums">
                              {Math.floor(share * 100)}%
                            </span>
                          )}
                        </div>
                      )}
                      {share !== null && (
                        <div className="mt-1.5 h-1.5 rounded-full bg-[var(--viz-empty)]">
                          <div
                            className="h-full rounded-full bg-[var(--series-green)]"
                            style={{ width: `${share * 100}%` }}
                          />
                        </div>
                      )}
                    </button>
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={tr("Top up {0}", a.title)}
                      onClick={() => setOpen({ what: "move", item: a })}
                    >
                      <Plus />
                      <span className="hidden sm:inline">{tr("Top up")}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </CardContent>

      {open?.what === "edit" && (
        <SavingsDialog
          savings={current ?? undefined}
          currency={DEFAULT}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.what === "move" && current && (
        <SavingsMoveDialog savings={current} onClose={() => setOpen(null)} />
      )}
    </Card>
  );
}
