import { Briefcase, FileText, KanbanSquare, LayoutDashboard } from "lucide-react";

export const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/jobs", label: "Вакансии дня", icon: Briefcase },
  { to: "/resumes", label: "Резюме", icon: FileText },
  { to: "/applications", label: "Отклики", icon: KanbanSquare },
] as const;
