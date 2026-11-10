import type { AppStatus } from "@/api/client";

export const APP_STATUSES: { id: AppStatus; label: string; hint: string }[] = [
  { id: "saved", label: "Сохранено", hint: "хочу откликнуться" },
  { id: "applied", label: "Отклик", hint: "отправлено, ждём ответа" },
  { id: "screening", label: "Скрининг", hint: "звонок с рекрутером" },
  { id: "interview", label: "Интервью", hint: "технические / финальные" },
  { id: "offer", label: "Оффер", hint: "" },
  { id: "rejected", label: "Отказ", hint: "" },
  { id: "ghosted", label: "Нет ответа", hint: "21+ день без движения" },
];

export const STATUS_LABEL = Object.fromEntries(APP_STATUSES.map((s) => [s.id, s.label])) as Record<
  AppStatus,
  string
>;

export const FUNNEL_LABEL: Record<string, string> = {
  applied: "Отклик",
  screening: "Скрининг",
  interview: "Интервью",
  offer: "Оффер",
};
