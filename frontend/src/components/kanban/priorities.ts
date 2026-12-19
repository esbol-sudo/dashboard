import { tr } from "@/lib/i18n";
export const PRIORITIES = [
  { value: 0, label: tr("No priority") },
  { value: 1, label: tr("Low") },
  { value: 2, label: tr("Medium") },
  { value: 3, label: tr("High") },
] as const;
