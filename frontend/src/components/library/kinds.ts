import { BookOpen, Clapperboard, Link2, MonitorPlay, Tv, type LucideIcon } from "lucide-react";

import type { LibraryItem, LibraryKind, LibraryStatus } from "@/api/client";
import { tr } from "@/lib/i18n";

/** The section's name, in one place so it is easy to rename. */
export const LIBRARY_NAME = tr("Library");

export const KINDS: {
  kind: LibraryKind;
  label: string;
  many: string;
  creator: string;
  icon: LucideIcon;
  color: string;
}[] = [
  {
    kind: "book",
    label: tr("Book"),
    many: tr("Books"),
    creator: tr("Author"),
    icon: BookOpen,
    color: "orange",
  },
  {
    kind: "film",
    label: tr("Film"),
    many: tr("Films"),
    creator: tr("Director"),
    icon: Clapperboard,
    color: "violet",
  },
  {
    kind: "series",
    label: tr("Series"),
    many: tr("TV series"),
    creator: tr("Creator"),
    icon: Tv,
    color: "magenta",
  },
  {
    kind: "video",
    label: tr("Video"),
    many: tr("Videos"),
    creator: tr("Channel"),
    icon: MonitorPlay,
    color: "red",
  },
  {
    kind: "link",
    label: tr("Link"),
    many: tr("Links"),
    creator: tr("Site or author"),
    icon: Link2,
    color: "blue",
  },
];

export const kindOf = (k: LibraryKind) => KINDS.find((x) => x.kind === k)!;

/** Status names depend on the kind: a book is read, a film is watched. */
export function statusLabel(s: LibraryStatus, k: LibraryKind): string {
  const book = k === "book";
  if (s === "want") return book ? tr("Want to read") : tr("Want to watch");
  if (s === "doing") return book ? tr("Reading") : tr("Watching");
  return book ? tr("Read") : tr("Watched");
}

export const STATUSES: LibraryStatus[] = ["done", "doing", "want"];

export const itemText = (i: LibraryItem) =>
  [i.title, i.creator, i.review, i.takeaways, i.url].filter(Boolean).join(" ");

/** A small stable number from the title, to vary the generated covers. */
export function seed(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The YouTube video id of a link, if it is one. */
export function youtubeId(url: string | null): string | null {
  if (!url) return null;
  const m = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/,
  );
  return m ? m[1] : null;
}
