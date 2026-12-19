import { FlaskConical, Frown, NotebookPen, Stethoscope, Thermometer } from "lucide-react";

import type { HealthRecordKind } from "@/api/client";
import { tr } from "@/lib/i18n";

/** `ends`: complaints and illnesses go on until marked as resolved. */
export const RECORD_KINDS: {
  value: HealthRecordKind;
  label: string;
  icon: typeof Frown;
  ends: boolean;
  placeholder: string;
}[] = [
  {
    value: "complaint",
    label: tr("Complaint"),
    icon: Frown,
    ends: true,
    placeholder: tr("Headache"),
  },
  { value: "illness", label: tr("Illness"), icon: Thermometer, ends: true, placeholder: tr("Flu") },
  {
    value: "test",
    label: tr("Test result"),
    icon: FlaskConical,
    ends: false,
    placeholder: tr("Blood test"),
  },
  {
    value: "visit",
    label: tr("Doctor visit"),
    icon: Stethoscope,
    ends: false,
    placeholder: tr("Dentist"),
  },
  {
    value: "other",
    label: tr("Other"),
    icon: NotebookPen,
    ends: false,
    placeholder: tr("Vaccination"),
  },
];

export const recordKind = (k: HealthRecordKind) => RECORD_KINDS.find((x) => x.value === k)!;

export const ACTIVITIES = ["Gym", "Running", "Walking", "Football", "Swimming", "Cycling", "Yoga"];
