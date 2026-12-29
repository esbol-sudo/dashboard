import { Check, ExternalLink, Globe, Pin, PinOff } from "lucide-react";

import type { Note } from "@/api/client";
import { useSaveNote } from "@/api/notes";
import { Md } from "@/components/markdown";
import { fmtDay, todayISO } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { host, kindOf, noteData, paper } from "./kinds";

const TILTS = [
  "-rotate-[0.6deg]",
  "rotate-[0.5deg]",
  "rotate-0",
  "-rotate-[0.3deg]",
  "rotate-[0.8deg]",
];

/** A sticky note on the board. */
export function NoteCard({ note: n, onOpen }: { note: Note; onOpen: () => void }) {
  const save = useSaveNote();
  const k = kindOf(n.kind);
  const toggle = (patch: Partial<Note>) => save.mutate({ id: n.id, data: noteData(n, patch) });
  const overdue = n.kind === "remember" && !n.done && n.remind_on && n.remind_on < todayISO();

  return (
    <article
      className={cn(
        "group relative mb-4 break-inside-avoid rounded-2xl border p-4 shadow-soft transition-all duration-200 hover:z-10 hover:-translate-y-0.5 hover:rotate-0 hover:shadow-lg",
        TILTS[n.id % TILTS.length],
        n.done && "opacity-55",
      )}
      style={{
        background: paper(n.color, n.pinned ? 22 : 14),
        borderColor: `color-mix(in oklab, var(--series-${n.color}) 30%, var(--border))`,
      }}
    >
      <div
        aria-hidden
        className="absolute inset-x-6 top-0 h-1 rounded-b-full"
        style={{ background: `var(--series-${n.color})` }}
      />
      <header className="flex items-start gap-2">
        {n.kind === "remember" ? (
          <button
            type="button"
            aria-label={n.done ? tr("Mark as not done") : tr("Mark as done")}
            aria-pressed={n.done}
            onClick={() => toggle({ done: !n.done })}
            className={cn(
              "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors",
              n.done
                ? "border-[var(--series-green)] bg-[var(--series-green)] text-white"
                : "border-[var(--series-red)] text-transparent hover:text-[var(--series-red)]",
            )}
          >
            <Check className="size-3" strokeWidth={3} />
          </button>
        ) : (
          <k.icon
            className="mt-0.5 size-4 shrink-0"
            style={{ color: `var(--series-${n.color})` }}
            aria-label={k.label}
          />
        )}
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "min-w-0 flex-1 text-left leading-snug font-semibold break-words hover:underline",
            n.done && "line-through",
            !n.title && "font-normal text-muted-foreground",
          )}
        >
          {n.title ?? (n.url ? host(n.url) : tr("Untitled"))}
        </button>
        <button
          type="button"
          aria-label={n.pinned ? tr("Unpin") : tr("Pin to the top")}
          onClick={() => toggle({ pinned: !n.pinned })}
          className={cn(
            "-mt-1 -mr-1 rounded-md p-1 text-muted-foreground transition-opacity hover:bg-background/50 hover:text-foreground",
            n.pinned
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
          )}
        >
          {n.pinned ? <Pin className="size-4 fill-current" /> : <PinOff className="size-4" />}
        </button>
      </header>

      {n.body && <Md text={n.body} className="mt-2 break-words text-foreground/90" />}

      {n.url && (
        <a
          href={n.url}
          target="_blank"
          rel="noreferrer noopener"
          className="mt-3 flex items-center gap-2 rounded-xl bg-background/55 px-3 py-2 text-sm transition-colors hover:bg-background/80"
        >
          <Globe className="size-4 shrink-0" style={{ color: `var(--series-${n.color})` }} />
          <span className="min-w-0 flex-1 truncate">{host(n.url)}</span>
          <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
        </a>
      )}

      <footer className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
        <span>{fmtDay(n.created_at.slice(0, 10))}</span>
        {n.remind_on && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-medium",
              overdue ? "bg-destructive/15 text-destructive" : "bg-background/55",
            )}
          >
            {overdue
              ? tr("overdue since {0}", fmtDay(n.remind_on))
              : tr("by {0}", fmtDay(n.remind_on))}
          </span>
        )}
      </footer>
    </article>
  );
}
