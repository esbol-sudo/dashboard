import { BellRing, Lightbulb, Link2, StickyNote, type LucideIcon } from "lucide-react";

import type { Note, NoteKind } from "@/api/client";
import { tr } from "@/lib/i18n";

export const KINDS: {
  kind: NoteKind;
  label: string;
  many: string;
  icon: LucideIcon;
  color: string;
}[] = [
  { kind: "idea", label: tr("Idea"), many: tr("Ideas"), icon: Lightbulb, color: "yellow" },
  { kind: "link", label: tr("Link"), many: tr("Links"), icon: Link2, color: "blue" },
  {
    kind: "remember",
    label: tr("Don't forget"),
    many: tr("Don't forget"),
    icon: BellRing,
    color: "red",
  },
  { kind: "note", label: tr("Note"), many: tr("Notes"), icon: StickyNote, color: "violet" },
];

export const kindOf = (k: NoteKind) => KINDS.find((x) => x.kind === k)!;

/** "kubernetes.io" from a link, or the link itself when it doesn't parse. */
export function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** A tinted paper colour for the note, readable in light and dark. */
export const paper = (token: string, strength = 14) =>
  `color-mix(in oklab, var(--series-${token}) ${strength}%, var(--card))`;

export const noteText = (n: Note) => [n.title, n.body, n.url].filter(Boolean).join(" ");

export function noteData(n: Note, patch: Partial<Note> = {}) {
  const x = { ...n, ...patch };
  return {
    kind: x.kind,
    title: x.title,
    body: x.body,
    url: x.url,
    color: x.color,
    remind_on: x.remind_on,
    pinned: x.pinned,
    done: x.done,
  };
}
