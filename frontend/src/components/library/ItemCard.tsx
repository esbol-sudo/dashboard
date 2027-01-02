import { Link2 } from "lucide-react";

import type { LibraryItem } from "@/api/client";
import { fmtDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { Cover } from "./Cover";
import { host, kindOf, statusLabel } from "./kinds";
import { Stars } from "./Stars";

export function ItemCard({ item, onOpen }: { item: LibraryItem; onOpen: () => void }) {
  const k = kindOf(item.kind);
  const wide = item.kind === "video" || item.kind === "link";
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex gap-3 rounded-2xl border border-border/70 bg-card p-3 text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Cover
        item={item}
        className={cn(
          wide ? "w-32" : "w-20",
          "self-start transition-transform group-hover:-rotate-2",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="line-clamp-2 leading-snug font-medium">{item.title}</div>
        {item.creator && (
          <div className="truncate text-xs text-muted-foreground">{item.creator}</div>
        )}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span
            className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5"
            style={{ background: `color-mix(in oklab, var(--series-${k.color}) 14%, transparent)` }}
          >
            <k.icon className="size-3" /> {k.label}
          </span>
          {item.status !== "done" && <span>{statusLabel(item.status, item.kind)}</span>}
          {item.finished_on && <span className="tabular-nums">{fmtDate(item.finished_on)}</span>}
          <Stars value={item.rating} />
        </div>
        {item.takeaways && (
          <p className="mt-1 line-clamp-2 border-l-2 border-[var(--series-green)] pl-2 text-xs text-muted-foreground">
            {item.takeaways.replace(/^[-*]\s+/gm, "").replace(/\n+/g, " · ")}
          </p>
        )}
        {!item.takeaways && item.review && (
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground italic">{item.review}</p>
        )}
        {item.url && (
          <span className="mt-auto inline-flex items-center gap-1 pt-1 text-xs text-[var(--series-blue)]">
            <Link2 className="size-3" /> {host(item.url)}
          </span>
        )}
      </div>
    </button>
  );
}
