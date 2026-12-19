import {
  BookOpen,
  FileText,
  FlaskConical,
  GraduationCap,
  Library,
  PlayCircle,
  Shapes,
  type LucideIcon,
} from "lucide-react";

import type { LearningKind, LearningResource, LearningStatus, LearningUnit } from "@/api/client";
import { tr, trData } from "@/lib/i18n";

export const KINDS: { value: LearningKind; label: string; icon: LucideIcon; color: string }[] = [
  { value: "course", label: tr("Course"), icon: GraduationCap, color: "violet" },
  { value: "book", label: tr("Book"), icon: BookOpen, color: "orange" },
  { value: "video", label: tr("Video"), icon: PlayCircle, color: "red" },
  { value: "article", label: tr("Article"), icon: FileText, color: "blue" },
  { value: "docs", label: tr("Docs"), icon: Library, color: "aqua" },
  { value: "lab", label: tr("Lab"), icon: FlaskConical, color: "green" },
  { value: "other", label: tr("Other"), icon: Shapes, color: "magenta" },
];
export const kindOf = (k: LearningKind) => KINDS.find((x) => x.value === k) ?? KINDS[6];

export const COLUMNS: { status: LearningStatus; label: string; empty: string }[] = [
  { status: "backlog", label: tr("To learn"), empty: tr("Saved resources wait here") },
  { status: "in_progress", label: tr("In progress"), empty: tr("Drag something here to start") },
  { status: "done", label: tr("Done"), empty: tr("Finished courses and books land here") },
];

/** The library sits outside the board; a card can be moved there and back. */
export const LIBRARY = { status: "shelf" as LearningStatus, label: tr("Library") };
export const ALL_COLUMNS = [LIBRARY, ...COLUMNS];

export const UNITS: { value: LearningUnit; label: string }[] = [
  { value: "%", label: tr("Percent") },
  { value: "pages", label: tr("Pages") },
  { value: "lessons", label: tr("Lessons") },
  { value: "chapters", label: tr("Chapters") },
  { value: "videos", label: tr("Videos") },
  { value: "hours", label: tr("Hours") },
];

export const PLATFORMS = [
  "Udemy",
  "KodeKloud",
  "Coursera",
  "YouTube",
  "O'Reilly",
  "Pluralsight",
  "A Cloud Guru",
  "Linux Foundation",
  "freeCodeCamp",
  "Kindle",
];

const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** "42%", "p. 120 / 320", "7 / 24 lessons" */
export function progressLabel(r: LearningResource): string {
  if (r.unit === "%") return `${num(r.progress)}%`;
  if (r.unit === "pages")
    return r.total
      ? tr("p. {0} / {1}", num(r.progress), num(r.total))
      : tr("p. {0}", num(r.progress));
  return r.total
    ? `${num(r.progress)} / ${num(r.total)} ${trData(r.unit)}`
    : `${num(r.progress)} ${trData(r.unit)}`;
}
