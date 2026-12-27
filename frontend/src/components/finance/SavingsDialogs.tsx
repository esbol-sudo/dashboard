import { X } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { Currency, Savings } from "@/api/client";
import {
  useDeleteSavings,
  useDeleteSavingsEntry,
  useSaveSavings,
  useSavingsMove,
} from "@/api/finance";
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
import { Textarea } from "@/components/ui/textarea";
import { fmtDate, todayISO } from "@/lib/dates";
import { CURRENCIES, fmtMoney, parseMoney } from "@/lib/money";
import { tr } from "@/lib/i18n";

/** "" → null, "14,5" → 14.5; undefined when it isn't a rate. */
function parseRate(s: string): number | null | undefined {
  const t = s.trim().replace(",", ".").replace(/%$/, "");
  if (!t) return null;
  const n = Number(t);
  return /^\d{1,3}(\.\d{1,2})?$/.test(t) && n <= 100 ? n : undefined;
}

export function SavingsDialog({
  savings,
  currency,
  onClose,
}: {
  savings?: Savings;
  currency: Currency;
  onClose: () => void;
}) {
  const save = useSaveSavings();
  const del = useDeleteSavings();
  const [title, setTitle] = useState(savings?.title ?? "");
  const [bank, setBank] = useState(savings?.bank ?? "");
  const [cur, setCur] = useState<Currency>(savings?.currency ?? currency);
  const [rate, setRate] = useState(savings?.rate != null ? String(savings.rate) : "");
  const [target, setTarget] = useState(savings?.target ? String(savings.target) : "");
  const [balance, setBalance] = useState("");
  const [note, setNote] = useState(savings?.note ?? "");
  const rateValue = parseRate(rate);
  const targetValue = parseMoney(target);
  const balanceValue = parseMoney(balance);
  const bad =
    rateValue === undefined ||
    (target.trim() !== "" && targetValue === null) ||
    (balance.trim() !== "" && balanceValue === null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const data = {
      title: title.trim(),
      bank: bank.trim() || null,
      currency: cur,
      rate: rateValue ?? null,
      target: targetValue,
      note: note || null,
    };
    save.mutate(
      {
        id: savings?.id,
        data: savings ? data : { ...data, balance: balanceValue ?? 0, day: todayISO() },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{savings ? tr("Edit savings") : tr("New deposit")}</DialogTitle>
            <DialogDescription>
              {tr("A bank deposit, a savings account or cash you put aside.")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="s-title">{tr("Name")}</Label>
            <Input
              id="s-title"
              required
              autoFocus={!savings}
              maxLength={200}
              value={title}
              placeholder={tr("Deposit for a flat")}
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
              <Label htmlFor="s-bank">{tr("Bank")}</Label>
              <Input
                id="s-bank"
                maxLength={100}
                value={bank}
                placeholder="Kaspi"
                onChange={(e) => setBank(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="s-rate">{tr("Rate, % a year")}</Label>
              <Input
                id="s-rate"
                inputMode="decimal"
                value={rate}
                aria-invalid={rateValue === undefined}
                placeholder="14,5"
                onChange={(e) => setRate(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {!savings && (
              <div className="grid gap-2">
                <Label htmlFor="s-balance">{tr("Already there, {0}", cur)}</Label>
                <Input
                  id="s-balance"
                  inputMode="decimal"
                  value={balance}
                  aria-invalid={balance.trim() !== "" && balanceValue === null}
                  placeholder="0"
                  onChange={(e) => setBalance(e.target.value)}
                />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="s-target">{tr("Goal, {0}", cur)}</Label>
              <Input
                id="s-target"
                inputMode="decimal"
                value={target}
                aria-invalid={target.trim() !== "" && targetValue === null}
                placeholder={tr("optional")}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="s-note">{tr("Note")}</Label>
            <Textarea id="s-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <FormFooter
            submit={savings ? tr("Save") : tr("Add")}
            disabled={save.isPending || !title.trim() || bad}
            onDelete={
              savings &&
              (() => {
                if (confirm(tr("Delete “{0}” and its whole history?", savings.title)))
                  del.mutate(savings.id, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Move = "in" | "out" | "balance";

/** Put money in, take it out, or write down what the bank shows now (interest). */
export function SavingsMoveDialog({ savings, onClose }: { savings: Savings; onClose: () => void }) {
  const currency = savings.currency;
  const move = useSavingsMove();
  const delEntry = useDeleteSavingsEntry();
  const [kind, setKind] = useState<Move>("in");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(todayISO());
  const [note, setNote] = useState("");
  const value = parseMoney(amount);
  const money = (v: number) => fmtMoney(v, currency);
  const tooMuch = kind === "out" && value !== null && value > savings.balance;
  const same = kind === "balance" && value === savings.balance;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value === null) return;
    move.mutate(
      kind === "balance"
        ? { id: savings.id, balance: { balance: value, day } }
        : {
            id: savings.id,
            entry: { day, amount: kind === "out" ? -value : value, note: note.trim() || null },
          },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{savings.title}</DialogTitle>
            <DialogDescription>{tr("Now: {0}", money(savings.balance))}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2" role="group" aria-label={tr("What happened")}>
            <Pill active={kind === "in"} onClick={() => setKind("in")}>
              {tr("Put in")}
            </Pill>
            <Pill active={kind === "out"} onClick={() => setKind("out")}>
              {tr("Took out")}
            </Pill>
            <Pill active={kind === "balance"} onClick={() => setKind("balance")}>
              {tr("Balance now")}
            </Pill>
          </div>
          {kind === "balance" && (
            <p className="text-xs text-muted-foreground">
              {tr("Enter what the bank shows. The difference is saved as interest.")}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="m-amount">
                {kind === "balance" ? tr("Balance, {0}", currency) : tr("Amount, {0}", currency)}
              </Label>
              <Input
                id="m-amount"
                required
                autoFocus
                inputMode="decimal"
                value={amount}
                aria-invalid={(amount.trim() !== "" && value === null) || tooMuch}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="m-day">{tr("Date")}</Label>
              <Input
                id="m-day"
                type="date"
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </div>
          </div>
          {tooMuch && (
            <p className="text-xs text-destructive">{tr("There isn't that much in the account")}</p>
          )}
          {kind !== "balance" && (
            <div className="grid gap-2">
              <Label htmlFor="m-note">{tr("Note")}</Label>
              <Input
                id="m-note"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          )}
          <DialogFooter>
            <Button type="submit" disabled={move.isPending || value === null || tooMuch || same}>
              {tr("Save")}
            </Button>
          </DialogFooter>

          {savings.entries.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                {tr("History: {0}", savings.entries.length)}
              </summary>
              <ul className="mt-2 divide-y">
                {savings.entries.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-1.5">
                    <span className="w-24 shrink-0 text-xs text-muted-foreground">
                      {fmtDate(e.day)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {e.note === "balance" ? tr("Interest or correction") : e.note}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {e.amount > 0 ? "+" : "−"}
                      {money(Math.abs(e.amount))}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={tr("Delete this entry")}
                      disabled={delEntry.isPending}
                      onClick={() => delEntry.mutate({ id: savings.id, entry: e.id })}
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
