import {
  Activity,
  Briefcase,
  CalendarCheck,
  FileText,
  KanbanSquare,
  ListTodo,
  Sun,
} from "lucide-react";

export const NAV_GROUPS = [
  {
    label: "Личное",
    items: [
      { to: "/", label: "Сегодня", icon: Sun },
      { to: "/metrics", label: "Метрики", icon: Activity },
      { to: "/habits", label: "Привычки", icon: CalendarCheck },
      { to: "/tasks", label: "Задачи", icon: ListTodo },
    ],
  },
  {
    label: "Карьера",
    items: [
      { to: "/jobs", label: "Вакансии дня", icon: Briefcase },
      { to: "/resumes", label: "Резюме", icon: FileText },
      { to: "/applications", label: "Отклики", icon: KanbanSquare },
    ],
  },
] as const;
