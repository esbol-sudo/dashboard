import { X } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { Currency, Debt } from "@/api/client";
import { useDeleteDebt, useDeleteDebtPayment, usePayDebt, useSaveDebt } from "@/api/finance";
import { FormFooter, Pill } from "@/components/formbits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate, todayISO } from "@/lib/dates";
import { CURRENCIES, fmtMoney, parseMoney } from "@/lib/money";
import { tr } from "@/lib/i18n";

export function DebtDialog({
  debt,
  currency,
  onClose,
}: {
  debt?: Debt;
  currency: Currency;
  onClose: () => void;
}) {
  const save = useSaveDebt();
  const del = useDeleteDebt();
  const [title, setTitle] = useState(debt?.title ?? "");
  const [amount, setAmount] = useState(debt ? String(debt.amount) : "");
  const [cur, setCur] = useState<Currency>(debt?.currency ?? currency);
  const [due, setDue] = useState(debt?.due_on ?? "");
  const [note, setNote] = useState(debt?.note ?? "");
  const value = parseMoney(amount);
  const belowPaid = debt && value !== null && value < debt.paid;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: debt?.id,
        data: {
          title: title.trim(),
          amount: value!,
          currency: cur,
          due_on: due || null,
          note: note || null,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{debt ? tr("Edit debt") : tr("New debt")}</DialogTitle>
            <DialogDescription>
              {tr("Who you owe and how much. Payments bring down what is left.")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="d-title">{tr("To whom or what for")}</Label>
            <Input
              id="d-title"
              required
              autoFocus={!debt}
              maxLength={200}
              value={title}
              placeholder={tr("Brother, car loan, Kaspi Red")}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>{tr("Currency")}</Label>
            <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Currency")}>
              {CURRENCIES.map((c) => (
                <Pill key={c.value} active={cur === c.value} onClick={() => setCur(c.value)}>
                  {c.label}
                </Pill>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="d-amount">{tr("Owed in all, {0}", cur)}</Label>
              <Input
                id="d-amount"
                required
                inputMode="decimal"
                value={amount}
                aria-invalid={(amount.trim() !== "" && value === null) || belowPaid}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="d-due">{tr("Pay back by")}</Label>
              <Input id="d-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
          </div>
          {belowPaid && (
            <p className="text-xs text-destructive">
              {tr("Already paid {0}, the debt can't be smaller.", fmtMoney(debt.paid, cur))}
            </p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="d-note">{tr("Note")}</Label>
            <Textarea id="d-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <FormFooter
            submit={debt ? tr("Save") : tr("Add")}
            disabled={save.isPending || !title.trim() || value === null || !!belowPaid}
            onDelete={
              debt &&
              (() => {
                if (confirm(tr("Delete “{0}” and its whole history?", debt.title)))
                  del.mutate(debt.id, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Record a payment; it can also go to the expenses as "Debt". */
export function DebtPayDialog({
  debt,
  financeCurrency,
  onClose,
}: {
  debt: Debt;
  financeCurrency: Currency;
  onClose: () => void;
}) {
  const pay = usePayDebt();
  const delPayment = useDeleteDebtPayment();
  const [amount, setAmount] = useState(debt.left ? String(debt.left) : "");
  const [day, setDay] = useState(todayISO());
  const [note, setNote] = useState("");
  const sameCurrency = debt.currency === financeCurrency;
  const [asExpense, setAsExpense] = useState(sameCurrency);
  const value = parseMoney(amount);
  const money = (v: number) => fmtMoney(v, debt.currency);
  const tooMuch = value !== null && value > debt.left;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    pay.mutate(
      {
        id: debt.id,
        data: { day, amount: value!, note: note.trim() || null },
        expense: sameCurrency && asExpense ? tr("Debt") : undefined,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{debt.title}</DialogTitle>
            <DialogDescription>
              {tr("Left to pay: {0} of {1}", money(debt.left), money(debt.amount))}
            </DialogDescription>
          </DialogHeader>
          {debt.left > 0 && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="p-amount">{tr("Paid, {0}", debt.currency)}</Label>
                  <Input
                    id="p-amount"
                    required
                    autoFocus
                    inputMode="decimal"
                    value={amount}
                    aria-invalid={(amount.trim() !== "" && value === null) || tooMuch}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="p-day">{tr("Date")}</Label>
                  <Input
                    id="p-day"
                    type="date"
                    required
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                  />
                </div>
              </div>
              {tooMuch && (
                <p className="text-xs text-destructive">{tr("That is more than is left to pay")}</p>
              )}
              <div className="grid gap-2">
                <Label htmlFor="p-note">{tr("Note")}</Label>
                <Input
                  id="p-note"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              {sameCurrency && (
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={asExpense} onCheckedChange={setAsExpense} />
                  {tr("Also add to expenses as “{0}”", tr("Debt"))}
                </label>
              )}
              <DialogFooter>
                <Button type="submit" disabled={pay.isPending || value === null || tooMuch}>
                  {tr("Save")}
                </Button>
              </DialogFooter>
            </>
          )}
          {debt.payments.length > 0 && (
            <details className="text-sm" open={debt.left === 0}>
              <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                {tr("Payments: {0}", debt.payments.length)}
              </summary>
              <ul className="mt-2 divide-y">
                {debt.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-1.5">
                    <span className="w-24 shrink-0 text-xs text-muted-foreground">
                      {fmtDate(p.day)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {p.note}
                    </span>
                    <span className="shrink-0 tabular-nums">{money(p.amount)}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={tr("Delete this entry")}
                      disabled={delPayment.isPending}
                      onClick={() => delPayment.mutate({ id: debt.id, payment: p.id })}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
