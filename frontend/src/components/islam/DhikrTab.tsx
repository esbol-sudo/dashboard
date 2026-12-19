import { Pencil, Plus, RotateCcw, Undo2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { Dhikr } from "@/api/client";
import { useCountDhikr, useDeleteIslamItem, useDhikrs, useSaveDhikr } from "@/api/islam";
import { EmptyState } from "@/components/common";
import { FormFooter } from "@/components/formbits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { canonical, tr, trData } from "@/lib/i18n";

/** The tasbih said after prayer. */
const TASBIH = [
  { title: "SubhanAllah", arabic: "سُبْحَانَ اللَّهِ", target: 33 },
  { title: "Alhamdulillah", arabic: "الْحَمْدُ لِلَّهِ", target: 33 },
  { title: "Allahu Akbar", arabic: "اللَّهُ أَكْبَرُ", target: 34 },
];

export function DhikrTab({ today }: { today: string }) {
  const dhikrs = useDhikrs(today);
  const save = useSaveDhikr();
  const count = useCountDhikr(today);
  const [editing, setEditing] = useState<Dhikr | "new" | null>(null);

  const addTasbih = async () => {
    for (const data of TASBIH) await save.mutateAsync({ data });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {tr("Tap a card to count. It starts from zero every day.")}
        </p>
        <Button onClick={() => setEditing("new")}>
          <Plus /> {tr("Dhikr")}
        </Button>
      </div>

      {dhikrs.data?.length === 0 && (
        <EmptyState>
          <p>{tr("No dhikr yet. Add your own or start with the tasbih: 33, 33 and 34.")}</p>
          <Button
            variant="outline"
            className="mt-3"
            disabled={save.isPending}
            onClick={() => void addTasbih().catch(() => undefined)}
          >
            {tr("Add the tasbih")}
          </Button>
        </EmptyState>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {dhikrs.data?.map((d) => {
          const done = d.today >= d.target;
          return (
            <div
              key={d.id}
              className={cn(
                "flex flex-col rounded-2xl border bg-card",
                done && "border-[var(--series-aqua)]",
              )}
            >
              <button
                type="button"
                aria-label={tr("Count {0}", trData(d.title))}
                onClick={() => count.mutate({ id: d.id, delta: 1 })}
                className="flex flex-1 touch-manipulation flex-col items-center gap-1 rounded-t-2xl px-4 pt-5 pb-3 text-center transition-colors select-none hover:bg-muted/50 active:bg-muted"
              >
                {d.arabic && (
                  <span lang="ar" dir="rtl" className="text-2xl leading-relaxed">
                    {d.arabic}
                  </span>
                )}
                <span className="font-medium">{trData(d.title)}</span>
                <span className="mt-1 text-4xl font-semibold tabular-nums">{d.today}</span>
                <span className="text-xs text-muted-foreground">
                  {done ? tr("goal of {0} reached", d.target) : tr("of {0}", d.target)}
                </span>
                <span className="mt-2 h-1.5 w-full rounded-full bg-[var(--viz-empty)]">
                  <span
                    className="block h-full rounded-full bg-[var(--series-aqua)] transition-[width]"
                    style={{ width: `${Math.min(100, (d.today / d.target) * 100)}%` }}
                  />
                </span>
              </button>
              <div className="flex items-center gap-0.5 border-t px-2 py-1">
                <span className="mr-auto pl-2 text-xs text-muted-foreground tabular-nums">
                  {tr("7 days: {0} · all: {1}", d.week, d.total)}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label={tr("Take one back from {0}", trData(d.title))}
                  title={tr("Take one back")}
                  disabled={!d.today}
                  onClick={() => count.mutate({ id: d.id, delta: -1 })}
                >
                  <Undo2 />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label={tr("Reset today's {0}", trData(d.title))}
                  title={tr("Reset today")}
                  disabled={!d.today}
                  onClick={() => {
                    if (confirm(tr("Reset today's count of {0}?", trData(d.title))))
                      count.mutate({ id: d.id, delta: -d.today });
                  }}
                >
                  <RotateCcw />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label={tr("Edit {0}", trData(d.title))}
                  title={tr("Edit")}
                  onClick={() => setEditing(d)}
                >
                  <Pencil />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <DhikrDialog
          dhikr={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function DhikrDialog({ dhikr, onClose }: { dhikr?: Dhikr; onClose: () => void }) {
  const save = useSaveDhikr();
  const del = useDeleteIslamItem();
  const [title, setTitle] = useState(trData(dhikr?.title ?? ""));
  const [arabic, setArabic] = useState(dhikr?.arabic ?? "");
  const [target, setTarget] = useState(String(dhikr?.target ?? 33));
  const n = Number(target);
  const valid = title.trim() && Number.isInteger(n) && n >= 1 && n <= 100_000;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: dhikr?.id,
        data: { title: canonical(title.trim()), arabic: arabic || null, target: n },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{dhikr ? tr("Edit dhikr") : tr("New dhikr")}</DialogTitle>
            <DialogDescription>{tr("The goal is per day.")}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <div className="grid gap-2">
              <Label htmlFor="d-title">{tr("Name")}</Label>
              <Input
                id="d-title"
                required
                autoFocus={!dhikr}
                maxLength={200}
                value={title}
                placeholder={tr("Astaghfirullah")}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="d-target">{tr("Goal")}</Label>
              <Input
                id="d-target"
                required
                inputMode="numeric"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="d-arabic">{tr("In Arabic (optional)")}</Label>
            <Input
              id="d-arabic"
              lang="ar"
              dir="rtl"
              value={arabic}
              onChange={(e) => setArabic(e.target.value)}
            />
          </div>
          <FormFooter
            submit={dhikr ? tr("Save") : tr("Add")}
            disabled={save.isPending || !valid}
            onDelete={
              dhikr &&
              (() => {
                if (confirm(tr("Delete {0} and its whole history?", trData(dhikr.title))))
                  del.mutate({ what: "dhikr", id: dhikr.id }, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
