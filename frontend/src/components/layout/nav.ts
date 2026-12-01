import {
  Activity,
  CalendarCheck,
  CalendarDays,
  FolderKanban,
  GraduationCap,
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
      { to: "/projects", label: "Projects", icon: FolderKanban },
    ],
  },
  {
    label: "Career",
    items: [
      { to: "/scripts", label: "Scripts", icon: MessageSquareText },
      { to: "/prep", label: "Interview prep", icon: GraduationCap },
    ],
  },
] as const;
