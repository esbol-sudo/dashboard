import {
  Activity,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  FileText,
  GraduationCap,
  KanbanSquare,
  ListTodo,
  MessageSquareText,
  Sun,
  Timer,
} from "lucide-react";

export const NAV_GROUPS = [
  {
    label: "Personal",
    items: [
      { to: "/", label: "Today", icon: Sun },
      { to: "/calendar", label: "Calendar", icon: CalendarDays },
      { to: "/metrics", label: "Metrics", icon: Activity },
      { to: "/habits", label: "Habits", icon: CalendarCheck },
      { to: "/tasks", label: "Tasks", icon: ListTodo },
      { to: "/productivity", label: "Productivity", icon: Timer },
    ],
  },
  {
    label: "Career",
    items: [
      { to: "/jobs", label: "Jobs of the day", icon: Briefcase },
      { to: "/resumes", label: "Resumes", icon: FileText },
      { to: "/applications", label: "Applications", icon: KanbanSquare },
      { to: "/scripts", label: "Scripts", icon: MessageSquareText },
      { to: "/prep", label: "Interview prep", icon: GraduationCap },
    ],
  },
] as const;
