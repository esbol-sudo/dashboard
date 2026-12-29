import { BellRing, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import type { Note, NoteKind } from "@/api/client";
import { useNotes, useSaveNote } from "@/api/notes";
import { EmptyState, PageHeader } from "@/components/common";
import { Pill } from "@/components/formbits";
import { KINDS, noteData, noteText } from "@/components/notes/kinds";
import { NoteCard } from "@/components/notes/NoteCard";
import { NoteDialog } from "@/components/notes/NoteDialog";
import { QuickCapture } from "@/components/notes/QuickCapture";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDay, todayISO } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The "don't forget" items that are still open, the soonest first. */
function Reminders({ notes, onOpen }: { notes: Note[]; onOpen: (n: Note) => void }) {
  const save = useSaveNote();
  const today = todayISO();
  const open = notes
    .filter((n) => n.kind === "remember" && !n.done)
    .sort((a, b) => (a.remind_on ?? "9999").localeCompare(b.remind_on ?? "9999"));
  if (!open.length) return null;
  return (
    <section
      className="rounded-2xl border p-4"
      style={{
        background: "color-mix(in oklab, var(--series-red) 8%, var(--card))",
        borderColor: "color-mix(in oklab, var(--series-red) 30%, var(--border))",
      }}
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <BellRing className="size-4 text-[var(--series-red)]" /> {tr("Don't forget")}
        <span className="rounded-full bg-[var(--series-red)] px-1.5 text-[11px] text-white tabular-nums">
          {open.length}
        </span>
      </h2>
      <ul className="mt-2 flex flex-col">
        {open.slice(0, 6).map((n) => {
          const late = n.remind_on && n.remind_on < today;
          return (
            <li key={n.id} className="flex items-center gap-3 py-1.5 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--series-green)]"
                aria-label={tr("Mark as done")}
                onChange={() => save.mutate({ id: n.id, data: noteData(n, { done: true }) })}
              />
              <button
                type="button"
                onClick={() => onOpen(n)}
                className="min-w-0 flex-1 truncate text-left hover:underline"
              >
                {n.title ?? n.body ?? n.url}
              </button>
              {n.remind_on && (
                <span
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    late ? "font-medium text-destructive" : "text-muted-foreground",
                  )}
                >
                  {n.remind_on === today ? tr("today") : fmtDay(n.remind_on)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function NotesPage() {
  const notes = useNotes();
  const [filter, setFilter] = useState<NoteKind | "all">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Note | null>(null);
  const all = useMemo(() => notes.data ?? [], [notes.data]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter(
      (n) =>
        (filter === "all" || n.kind === filter) &&
        words.every((w) => noteText(n).toLowerCase().includes(w)),
    );
  }, [all, filter, q]);
  const count = (k: NoteKind) => all.filter((n) => n.kind === k).length;
  const current = open && all.find((n) => n.id === open.id);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={tr("Notes")}
        description={tr("Ideas, useful links and things you must not forget.")}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <QuickCapture />
        {notes.data && <Reminders notes={all} onOpen={setOpen} />}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Pill active={filter === "all"} onClick={() => setFilter("all")}>
          <Sparkles className="size-3.5" /> {tr("All")}{" "}
          <span className="opacity-70">{all.length}</span>
        </Pill>
        {KINDS.map((k) => (
          <Pill key={k.kind} active={filter === k.kind} onClick={() => setFilter(k.kind)}>
            <k.icon className="size-3.5" /> {k.many}
            <span className="opacity-70">{count(k.kind)}</span>
          </Pill>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={q}
            placeholder={tr("Search notes")}
            aria-label={tr("Search notes")}
            onChange={(e) => setQ(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {notes.isPending && <Skeleton className="h-64 w-full" />}
      {notes.isError && (
        <EmptyState>{tr("Couldn't load your data. Reload the page to try again.")}</EmptyState>
      )}
      {notes.data && !all.length && (
        <EmptyState>
          {tr("Nothing here yet. Write your first idea above: it takes a second.")}
        </EmptyState>
      )}
      {notes.data && all.length > 0 && !shown.length && (
        <EmptyState>{tr("No notes match.")}</EmptyState>
      )}
      <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
        {shown.map((n) => (
          <NoteCard key={n.id} note={n} onOpen={() => setOpen(n)} />
        ))}
      </div>

      {current && <NoteDialog key={current.id} note={current} onClose={() => setOpen(null)} />}
    </div>
  );
}
