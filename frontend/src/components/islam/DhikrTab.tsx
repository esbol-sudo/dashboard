import { Minus, Pencil, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { Dhikr } from "@/api/client";
import { useCountDhikr, useDeleteIslamItem, useDhikrs, useSaveDhikr } from "@/api/islam";
import { EmptyState } from "@/components/common";
import { FormFooter } from "@/components/formbits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

import { DhikrHistory } from "./DhikrHistory";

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
          {tr(
            "Tick what you have done today, or tap the number to count. At night the list resets.",
          )}
        </p>
        <Button onClick={() => setEditing("new")}>
          <Plus /> {tr("Add dhikr")}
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

      {!!dhikrs.data?.length && (
        <ul className="divide-y rounded-2xl border bg-card">
          {dhikrs.data.map((d) => {
            const done = d.today >= d.target;
            return (
              <li key={d.id} className="flex items-center gap-1.5 px-3 py-2.5 sm:gap-3 sm:px-4">
                <Checkbox
                  className="mr-1.5 size-7 rounded-lg"
                  aria-label={tr("{0}: done today", trData(d.title))}
                  checked={done}
                  onCheckedChange={() =>
                    count.mutate({ id: d.id, delta: done ? -d.today : d.target - d.today })
                  }
                />
                <div className="min-w-0 flex-1">
                  <div className={cn("font-medium break-words", done && "text-muted-foreground")}>
                    {trData(d.title)}
                  </div>
                  {d.arabic && (
                    <div lang="ar" dir="rtl" className="text-left text-lg leading-relaxed">
                      {d.arabic}
                    </div>
                  )}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label={tr("Take one back from {0}", trData(d.title))}
                  title={tr("Take one back")}
                  disabled={!d.today}
                  onClick={() => count.mutate({ id: d.id, delta: -1 })}
                >
                  <Minus />
                </Button>
                <button
                  type="button"
                  aria-label={tr("Count {0}", trData(d.title))}
                  title={tr("Add one")}
                  onClick={() => count.mutate({ id: d.id, delta: 1 })}
                  className={cn(
                    "min-w-16 touch-manipulation rounded-xl border px-2 py-2 text-center text-sm whitespace-nowrap tabular-nums transition-colors select-none hover:bg-muted/50 active:bg-muted sm:px-3",
                    done && "border-[var(--series-aqua)]",
                  )}
                >
                  <span className="text-base font-semibold">{d.today}</span>
                  <span className="text-muted-foreground"> / {d.target}</span>
                </button>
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
              </li>
            );
          })}
        </ul>
      )}

      {!!dhikrs.data?.length && <DhikrHistory dhikrs={dhikrs.data} today={today} />}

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
            <DialogDescription>{tr("What to say and how many times a day.")}</DialogDescription>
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
              <Label htmlFor="d-target">{tr("Times a day")}</Label>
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
