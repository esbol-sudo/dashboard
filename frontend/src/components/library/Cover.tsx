import { useState } from "react";

import type { LibraryItem } from "@/api/client";
import { cn } from "@/lib/utils";

import { kindOf, seed, youtubeId } from "./kinds";

/**
 * A cover drawn from the title: a book with a spine, a poster for films and
 * series, a thumbnail for videos (the real one for YouTube).
 */
export function Cover({ item, className }: { item: LibraryItem; className?: string }) {
  const k = kindOf(item.kind);
  const n = seed(item.title);
  const yt = youtubeId(item.url);
  const [broken, setBroken] = useState(false);
  const wide = item.kind === "video" || item.kind === "link";
  const angle = 120 + (n % 90);
  const shade = 28 + (n % 30);
  const c = `var(--series-${k.color})`;

  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-md shadow-sm ring-1 ring-black/10",
        wide ? "aspect-video" : "aspect-[3/4]",
        className,
      )}
      style={{
        background: `linear-gradient(${angle}deg, color-mix(in oklab, ${c} 92%, white), color-mix(in oklab, ${c} ${100 - shade}%, black))`,
      }}
      aria-hidden
    >
      {yt && !broken ? (
        <img
          src={`https://i.ytimg.com/vi/${yt}/mqdefault.jpg`}
          alt=""
          loading="lazy"
          onError={() => setBroken(true)}
          className="size-full object-cover"
        />
      ) : (
        <>
          {item.kind === "book" && (
            <div className="absolute inset-y-0 left-0 w-[9%] bg-black/25 shadow-[inset_-1px_0_0_rgba(255,255,255,.25)]" />
          )}
          <div
            className="absolute -right-4 -bottom-4 size-2/3 rounded-full bg-white/10"
            style={{ transform: `translate(${(n % 7) * 3}px, ${(n % 5) * -4}px)` }}
          />
          <k.icon className="absolute top-2 right-2 size-3.5 text-white/70" />
          <div
            className={cn(
              "absolute inset-x-0 bottom-0 flex flex-col gap-0.5 p-2 text-white",
              item.kind === "book" && "pl-[14%]",
            )}
          >
            <span className="line-clamp-4 font-serif text-[11px] leading-tight font-semibold [text-wrap:balance] [overflow-wrap:anywhere] hyphens-auto drop-shadow-sm">
              {item.title}
            </span>
            {item.creator && (
              <span className="truncate text-[10px] tracking-wide text-white/80 uppercase">
                {item.creator}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
