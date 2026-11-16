import type { AppStatus } from "@/api/client";

export const APP_STATUSES: { id: AppStatus; label: string; hint: string }[] = [
  { id: "saved", label: "Saved", hint: "want to apply" },
  { id: "applied", label: "Applied", hint: "sent, waiting to hear back" },
  { id: "screening", label: "Screening", hint: "recruiter call" },
  { id: "interview", label: "Interview", hint: "technical / final rounds" },
  { id: "offer", label: "Offer", hint: "" },
  { id: "rejected", label: "Rejected", hint: "" },
  { id: "ghosted", label: "No response", hint: "21+ days without movement" },
];

export const STATUS_LABEL = Object.fromEntries(APP_STATUSES.map((s) => [s.id, s.label])) as Record<
  AppStatus,
  string
>;

export const FUNNEL_LABEL: Record<string, string> = {
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
};
