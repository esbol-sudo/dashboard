import { Check, Plus } from "lucide-react";
import { useState } from "react";

import type { Currency, Debt } from "@/api/client";
import { useDebts } from "@/api/finance";
import { EmptyState } from "@/components/common";
import { DebtDialog, DebtPayDialog } from "@/components/finance/DebtDialogs";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate, todayISO } from "@/lib/dates";
import { CURRENCIES, fmtMoney } from "@/lib/money";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Open = { what: "edit"; item?: Debt } | { what: "pay"; item: Debt } | null;

const RED = "var(--series-red)";

/** Debts: who you owe, how much, how much is left. Red on purpose. */
export function DebtsCard({ currency }: { currency: Currency }) {
  const debts = useDebts();
  const [open, setOpen] = useState<Open>(null);
  const list = debts.data ?? [];
  const active = list.filter((d) => d.left > 0);
  const closed = list.filter((d) => d.left <= 0);
  const today = todayISO();
  const totals = CURRENCIES.map((c) => {
    const of = active.filter((d) => d.currency === c.value);
    return {
      currency: c.value,
      count: of.length,
      left: of.reduce((s, d) => s + d.left, 0),
      amount: of.reduce((s, d) => s + d.amount, 0),
    };
  })
    .filter((t) => t.count)
    .sort((a, b) => (a.currency === currency ? -1 : b.currency === currency ? 1 : 0));
  const current = open && list.find((d) => d.id === open.item?.id);

  return (
    <Card
      style={
        active.length
          ? { borderColor: `color-mix(in oklab, ${RED} 35%, var(--border))` }
          : undefined
      }
    >
      <CardHeader>
        <CardTitle>{tr("Debts")}</CardTitle>
        <CardAction>
          <Button
            size="icon"
            variant="ghost"
            aria-label={tr("Add a debt")}
            onClick={() => setOpen({ what: "edit" })}
          >
            <Plus />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {debts.isPending && <Skeleton className="h-24 w-full" />}
        {debts.isError && <EmptyState>{tr("Couldn't load your debts.")}</EmptyState>}
        {debts.data && !list.length && (
          <EmptyState>
            {tr("No debts. Add one to see how much is left to pay.")}
            <div className="mt-3">
              <Button size="sm" variant="secondary" onClick={() => setOpen({ what: "edit" })}>
                <Plus /> {tr("Add a debt")}
              </Button>
            </div>
          </EmptyState>
        )}
        {debts.data && list.length > 0 && !active.length && (
          <p className="flex items-center gap-2 text-sm font-medium text-[var(--series-green)]">
            <Check className="size-4" /> {tr("All debts are paid off.")}
          </p>
        )}
        {totals.length > 0 && (
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div>
              <div className="text-xs text-muted-foreground">{tr("Left to pay")}</div>
              {totals.map((t, i) => (
                <div
                  key={t.currency}
                  className={cn("tabular-nums", i ? "font-medium" : "text-2xl font-semibold")}
                  style={{ color: RED }}
                >
                  {fmtMoney(t.left, t.currency)}
                </div>
              ))}
            </div>
            <div className="flex gap-6 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">{tr("Debts")}</div>
                <div className="font-medium tabular-nums">{active.length}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">{tr("Paid off")}</div>
                {totals.map((t) => (
                  <div key={t.currency} className="font-medium tabular-nums">
                    {Math.floor(((t.amount - t.left) / t.amount) * 100)}%
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        {active.length > 0 && (
          <ul className="divide-y border-t">
            {active.map((d) => {
              const money = (v: number) => fmtMoney(v, d.currency);
              const paid = d.paid / d.amount;
              const late = d.due_on && d.due_on < today;
              return (
                <li key={d.id} className="flex items-center gap-2 py-2.5 text-sm">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left hover:text-primary"
                    aria-label={tr("Edit {0}", d.title)}
                    onClick={() => setOpen({ what: "edit", item: d })}
                  >
                    <div className="flex justify-between gap-3">
                      <span className="truncate font-medium">{d.title}</span>
                      <span className="shrink-0 font-medium tabular-nums" style={{ color: RED }}>
                        {money(d.left)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 text-xs text-muted-foreground">
                      <span className="truncate">
                        {tr("of {0}", money(d.amount))}
                        {d.due_on && (
                          <span className={cn(late && "font-medium text-destructive")}>
                            {" · "}
                            {late
                              ? tr("was due {0}", fmtDate(d.due_on))
                              : tr("by {0}", fmtDate(d.due_on))}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {tr("paid {0}%", Math.floor(paid * 100))}
                      </span>
                    </div>
                    {/* red is what is still owed, green is what is paid */}
                    <div
                      className="mt-1.5 flex h-1.5 gap-0.5 overflow-hidden rounded-full"
                      aria-hidden
                    >
                      {paid > 0 && (
                        <div
                          className="h-full rounded-full bg-[var(--series-green)]"
                          style={{ width: `${paid * 100}%` }}
                        />
                      )}
                      <div className="h-full flex-1 rounded-full" style={{ background: RED }} />
                    </div>
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={tr("Record a payment for {0}", d.title)}
                    onClick={() => setOpen({ what: "pay", item: d })}
                  >
                    <Check />
                    <span className="hidden sm:inline">{tr("Paid")}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {closed.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
              {tr("Paid off: {0}", closed.length)}
            </summary>
            <ul className="mt-2 flex flex-col gap-2">
              {closed.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className="flex w-full justify-between gap-3 text-left text-muted-foreground hover:text-foreground"
                    onClick={() => setOpen({ what: "pay", item: d })}
                  >
                    <span className="truncate line-through">{d.title}</span>
                    <span className="shrink-0 text-xs tabular-nums">
                      {fmtMoney(d.amount, d.currency)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>

      {open?.what === "edit" && (
        <DebtDialog debt={current ?? undefined} currency={currency} onClose={() => setOpen(null)} />
      )}
      {open?.what === "pay" && current && (
        <DebtPayDialog debt={current} financeCurrency={currency} onClose={() => setOpen(null)} />
      )}
    </Card>
  );
}
