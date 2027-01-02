import { ChevronLeft, ChevronRight, ExternalLink, Minus, Pencil, Plus } from "lucide-react";
import { useState } from "react";

import type { Currency, Transaction, TransactionKind, Wish } from "@/api/client";
import { useFinanceSummary, useSetCurrency, useTransactions, useWishes } from "@/api/finance";
import { EmptyState, PageHeader, StatTile } from "@/components/common";
import { BuyDialog, TransactionDialog, WishDialog } from "@/components/finance/FinanceDialogs";
import { DebtsCard } from "@/components/finance/DebtsCard";
import { MonthsChart } from "@/components/finance/MonthsChart";
import { SavingsCard } from "@/components/finance/SavingsCard";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate, fmtDay, fmtMonth, monthISO, shiftMonth, todayISO } from "@/lib/dates";
import { CURRENCIES, fmtMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { tr, trData } from "@/lib/i18n";

type Editing =
  | { what: "transaction"; item?: Transaction; kind?: TransactionKind }
  | { what: "wish"; item?: Wish }
  | { what: "buy"; item: Wish }
  | null;

export function FinancePage() {
  const [month, setMonth] = useState(monthISO());
  const summary = useFinanceSummary(month);
  const transactions = useTransactions(month);
  const wishes = useWishes();
  const setCurrency = useSetCurrency();
  const [editing, setEditing] = useState<Editing>(null);

  const s = summary.data;
  const failed = summary.isError || transactions.isError || wishes.isError;

  const header = (
    <PageHeader
      title={tr("Finance")}
      description={tr("Income, expenses and what you plan to buy.")}
      actions={
        s && (
          <>
            <Select
              value={s.currency}
              onValueChange={(v) => setCurrency.mutate(v as Currency)}
              disabled={setCurrency.isPending}
            >
              <SelectTrigger aria-label={tr("Currency")} title={tr("Amounts are not converted")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              onClick={() => setEditing({ what: "transaction", kind: "income" })}
            >
              <Plus /> {tr("Income")}
            </Button>
            <Button onClick={() => setEditing({ what: "transaction", kind: "expense" })}>
              <Minus /> {tr("Expense")}
            </Button>
          </>
        )
      }
    />
  );

  if (failed)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState>{tr("Couldn't load your data. Reload the page to try again.")}</EmptyState>
      </div>
    );
  if (!s)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );

  const money = (v: number) => fmtMoney(v, s.currency);
  const now = s.months[s.months.length - 1];
  const before = s.months[s.months.length - 2];
  const diff = now.expense - before.expense;
  const toBuy = wishes.data?.filter((w) => !w.bought_on) ?? [];
  const bought = wishes.data?.filter((w) => w.bought_on) ?? [];
  const isCurrent = month === monthISO();

  return (
    <div className="flex flex-col gap-6">
      {header}

      <div className="flex items-center gap-1">
        <Button
          size="icon"
          variant="ghost"
          aria-label={tr("Previous month")}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft />
        </Button>
        <span className="min-w-36 text-center font-medium" aria-live="polite">
          {fmtMonth(month)}
        </span>
        <Button
          size="icon"
          variant="ghost"
          aria-label={tr("Next month")}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight />
        </Button>
        {!isCurrent && (
          <Button variant="ghost" size="sm" onClick={() => setMonth(monthISO())}>
            {tr("This month")}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={tr("Expenses")}
          value={money(now.expense)}
          hint={
            before.expense
              ? diff
                ? tr(
                    diff > 0 ? "{0} more than the month before" : "{0} less than the month before",
                    money(Math.abs(diff)),
                  )
                : tr("same as the month before")
              : undefined
          }
        />
        <StatTile label={tr("Income")} value={money(now.income)} />
        <StatTile
          label={tr("Balance")}
          value={money(s.balance)}
          hint={tr("all time · {0} this month", money(now.income - now.expense))}
        />
        <StatTile
          label={tr("Planned purchases")}
          value={money(s.planned_total)}
          hint={tr("{0} on the list", toBuy.length)}
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{tr("By month")}</CardTitle>
            </CardHeader>
            <CardContent>
              <MonthsChart summary={s} />
            </CardContent>
          </Card>
          <SavingsCard month={month} />
          <DebtsCard currency={s.currency} />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{tr("Where it went")}</CardTitle>
          </CardHeader>
          <CardContent>
            {!s.expense_by_category.length && (
              <EmptyState>{tr("No expenses this month.")}</EmptyState>
            )}
            <ul className="flex flex-col gap-3">
              {s.expense_by_category.map((c) => (
                <li key={c.category} className="text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="truncate">{trData(c.category)}</span>
                    <span className="shrink-0 tabular-nums">
                      {money(c.amount)}{" "}
                      <span className="text-xs text-muted-foreground">
                        {Math.round((c.amount / now.expense) * 100)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-[var(--viz-empty)]">
                    <div
                      className="h-full rounded-full bg-[var(--series-orange)]"
                      style={{ width: `${(c.amount / now.expense) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle>{tr("Transactions")}</CardTitle>
          </CardHeader>
          <CardContent>
            {transactions.data?.length === 0 && (
              <EmptyState>{tr("Nothing recorded in {0}.", fmtMonth(month))}</EmptyState>
            )}
            <ul className="divide-y">
              {transactions.data?.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 py-2.5 text-left text-sm hover:text-primary"
                    onClick={() => setEditing({ what: "transaction", item: t })}
                  >
                    <span className="w-12 shrink-0 text-xs text-muted-foreground">
                      {fmtDay(t.day)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{trData(t.category)}</span>
                      {t.note && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {t.note}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {t.kind === "income" ? "+" : "−"}
                      {money(t.amount)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{tr("Want to buy")}</CardTitle>
            <CardAction>
              <Button
                size="icon"
                variant="ghost"
                aria-label={tr("Add an item to buy")}
                onClick={() => setEditing({ what: "wish" })}
              >
                <Plus />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {wishes.data && !toBuy.length && <EmptyState>{tr("The list is empty.")}</EmptyState>}
            <ul className="divide-y">
              {toBuy.map((w) => (
                <li key={w.id} className="flex items-center gap-1 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="truncate">{w.title}</span>
                      {w.url && (
                        <a
                          href={w.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={tr("Open the link for {0}", w.title)}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {[w.price && money(w.price), w.note].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    aria-label={tr("Edit {0}", w.title)}
                    onClick={() => setEditing({ what: "wish", item: w })}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setEditing({ what: "buy", item: w })}
                  >
                    {tr("Bought")}
                  </Button>
                </li>
              ))}
            </ul>
            {bought.length > 0 && (
              <details className={cn("text-sm", toBuy.length > 0 && "mt-3")}>
                <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                  {tr("Already bought: {0}", bought.length)}
                </summary>
                <ul className="mt-2 flex flex-col gap-2">
                  {bought.map((w) => (
                    <li key={w.id}>
                      <button
                        type="button"
                        className="flex w-full justify-between gap-3 text-left text-muted-foreground hover:text-foreground"
                        onClick={() => setEditing({ what: "wish", item: w })}
                      >
                        <span className="truncate">{w.title}</span>
                        <span className="shrink-0 text-xs tabular-nums">
                          {money(w.paid ?? 0)} · {fmtDate(w.bought_on!)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </CardContent>
        </Card>
      </div>

      {editing?.what === "transaction" && (
        <TransactionDialog
          transaction={editing.item}
          kind={editing.kind}
          day={isCurrent ? todayISO() : `${month}-01`}
          summary={s}
          onClose={() => setEditing(null)}
        />
      )}
      {editing?.what === "wish" && (
        <WishDialog wish={editing.item} currency={s.currency} onClose={() => setEditing(null)} />
      )}
      {editing?.what === "buy" && (
        <BuyDialog wish={editing.item} summary={s} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
