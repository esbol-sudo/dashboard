import {
  BookOpenCheck,
  Briefcase,
  ClipboardList,
  Flame,
  GraduationCap,
  HeartPulse,
  LibraryBig,
  ListTodo,
  MoonStar,
  MessageSquareText,
  NotebookPen,
  Sun,
  Wallet,
} from "lucide-react";
import { LIBRARY_NAME } from "@/components/library/kinds";
import { tr } from "@/lib/i18n";

export const NAV_GROUPS = [
  {
    label: tr("Personal"),
    items: [
      { to: "/", label: tr("Today"), icon: Sun },
      { to: "/notes", label: tr("Notes"), icon: NotebookPen },
      { to: "/library", label: LIBRARY_NAME, icon: LibraryBig },
      { to: "/habits", label: tr("Habits & metrics"), icon: Flame },
      { to: "/tasks", label: tr("Projects"), icon: ListTodo },
      { to: "/education", label: tr("Education"), icon: BookOpenCheck },
      { to: "/health", label: tr("Sport & health"), icon: HeartPulse },
      { to: "/finance", label: tr("Finance"), icon: Wallet },
      { to: "/islam", label: tr("Islam"), icon: MoonStar },
    ],
  },
  {
    label: tr("Career"),
    items: [
      { to: "/applications", label: tr("Applications"), icon: ClipboardList },
      { to: "/interviews", label: tr("Interviews"), icon: Briefcase },
      { to: "/scripts", label: tr("Scripts"), icon: MessageSquareText },
      { to: "/prep", label: tr("Interview prep"), icon: GraduationCap },
    ],
  },
] as const;
