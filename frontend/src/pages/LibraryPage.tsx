import { Plus, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import type { LibraryItem, LibraryKind, LibraryStatus } from "@/api/client";
import { useLibrary } from "@/api/library";
import { EmptyState, PageHeader, StatTile } from "@/components/common";
import { Pill } from "@/components/formbits";
import { ItemCard } from "@/components/library/ItemCard";
import { ItemDialog, type Draft } from "@/components/library/ItemDialog";
import { KINDS, LIBRARY_NAME, itemText } from "@/components/library/kinds";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { tr } from "@/lib/i18n";

type Open = { item: LibraryItem | null; draft: Draft } | null;

function Section({
  title,
  items,
  onOpen,
}: {
  title: string;
  items: LibraryItem[];
  onOpen: (i: LibraryItem) => void;
}) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-baseline gap-2 text-lg font-semibold tracking-tight">
        {title} <span className="text-sm font-normal text-muted-foreground">{items.length}</span>
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => (
          <ItemCard key={i.id} item={i} onOpen={() => onOpen(i)} />
        ))}
      </div>
    </section>
  );
}

export function LibraryPage() {
  const lib = useLibrary();
  const [kind, setKind] = useState<LibraryKind | "all">("all");
  const [status, setStatus] = useState<LibraryStatus | "all">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const all = useMemo(() => lib.data ?? [], [lib.data]);
  const year = new Date().getFullYear();

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter(
      (i) =>
        (kind === "all" || i.kind === kind) &&
        (status === "all" || i.status === status) &&
        words.every((w) => itemText(i).toLowerCase().includes(w)),
    );
  }, [all, kind, status, q]);

  // Now, then what's finished by year (newest first), then the wish list
  const byYear = new Map<string, LibraryItem[]>();
  for (const i of shown.filter((x) => x.status === "done")) {
    const y = i.finished_on?.slice(0, 4) ?? "";
    byYear.set(y, [...(byYear.get(y) ?? []), i]);
  }
  const years = [...byYear.keys()].sort((a, b) => (b || "0").localeCompare(a || "0"));

  const doneIn = (ks: LibraryKind[], y?: number) =>
    all.filter(
      (i) =>
        ks.includes(i.kind) && i.status === "done" && (!y || i.finished_on?.startsWith(String(y))),
    ).length;
  const rated = all.filter((i) => i.rating);
  const avg = rated.length ? rated.reduce((s, i) => s + (i.rating ?? 0), 0) / rated.length : 0;
  const count = (k: LibraryKind) => all.filter((i) => i.kind === k).length;
  const current = open?.item ? (all.find((i) => i.id === open.item!.id) ?? null) : null;
  const add = () =>
    setOpen({
      item: null,
      draft: {
        kind: kind === "all" ? "book" : kind,
        status: status === "all" ? undefined : status,
      },
    });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={LIBRARY_NAME}
        description={tr(
          "Books you read, films and series you watched, useful videos: with a review and what each gave you.",
        )}
        actions={
          <Button onClick={add}>
            <Plus /> {tr("Add")}
          </Button>
        }
      />

      {lib.data && all.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label={tr("Books read")}
            value={doneIn(["book"])}
            hint={tr("{0} in {1}", doneIn(["book"], year), year)}
          />
          <StatTile
            label={tr("Films and series watched")}
            value={doneIn(["film", "series"])}
            hint={tr("{0} in {1}", doneIn(["film", "series"], year), year)}
          />
          <StatTile label={tr("Videos and links")} value={count("video") + count("link")} />
          <StatTile
            label={tr("Average rating")}
            value={avg ? `★ ${avg.toFixed(1)}` : "—"}
            hint={tr("{0} {0|rating|ratings}", rated.length)}
          />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Pill active={kind === "all"} onClick={() => setKind("all")}>
            <Sparkles className="size-3.5" /> {tr("All")}{" "}
            <span className="opacity-70">{all.length}</span>
          </Pill>
          {KINDS.map((k) => (
            <Pill key={k.kind} active={kind === k.kind} onClick={() => setKind(k.kind)}>
              <k.icon className="size-3.5" /> {k.many}
              <span className="opacity-70">{count(k.kind)}</span>
            </Pill>
          ))}
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={q}
              placeholder={tr("Search titles, reviews, notes")}
              aria-label={tr("Search titles, reviews, notes")}
              onChange={(e) => setQ(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["all", "done", "doing", "want"] as const).map((s) => (
            <Pill key={s} active={status === s} onClick={() => setStatus(s)}>
              {s === "all"
                ? tr("Any status")
                : s === "done"
                  ? tr("Finished")
                  : s === "doing"
                    ? tr("In progress")
                    : tr("On the list")}
            </Pill>
          ))}
        </div>
      </div>

      {lib.isPending && <Skeleton className="h-64 w-full" />}
      {lib.isError && (
        <EmptyState>{tr("Couldn't load your data. Reload the page to try again.")}</EmptyState>
      )}
      {lib.data && !all.length && (
        <EmptyState>
          {tr("Nothing here yet. Add the last book you read or film you watched.")}
        </EmptyState>
      )}
      {lib.data && all.length > 0 && !shown.length && (
        <EmptyState>{tr("Nothing matches.")}</EmptyState>
      )}

      <Section
        title={tr("Now")}
        items={shown.filter((i) => i.status === "doing")}
        onOpen={(i) => setOpen({ item: i, draft: { kind: i.kind } })}
      />
      {years.map((y) => (
        <Section
          key={y}
          title={y || tr("Finished, no date")}
          items={byYear.get(y)!}
          onOpen={(i) => setOpen({ item: i, draft: { kind: i.kind } })}
        />
      ))}
      <Section
        title={tr("On the list")}
        items={shown.filter((i) => i.status === "want")}
        onOpen={(i) => setOpen({ item: i, draft: { kind: i.kind } })}
      />

      {open && (
        <ItemDialog
          key={current?.id ?? "new"}
          item={current}
          draft={open.draft}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
