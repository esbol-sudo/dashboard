import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";

import { ISLAM_TABS, type IslamTab } from "@/components/islam/tabs";
import { AppLayout } from "@/components/layout/AppLayout";
import { ApplicationsPage } from "@/pages/ApplicationsPage";
import { EducationPage } from "@/pages/EducationPage";
import { FinancePage } from "@/pages/FinancePage";
import { HabitsPage } from "@/pages/HabitsPage";
import { HealthPage } from "@/pages/HealthPage";
import { InterviewsPage } from "@/pages/InterviewsPage";
import { IslamPage } from "@/pages/IslamPage";
import { LibraryPage } from "@/pages/LibraryPage";
import { NotesPage } from "@/pages/NotesPage";
import { PrepPage } from "@/pages/PrepPage";
import { ScriptsPage } from "@/pages/ScriptsPage";
import { BoardPage, ProjectsPage } from "@/pages/TasksPage";
import { TodayPage } from "@/pages/TodayPage";
import { tr } from "@/lib/i18n";

const rootRoute = createRootRoute({
  component: AppLayout,
  notFoundComponent: () => <p className="text-muted-foreground">{tr("Page not found.")}</p>,
});

const page = <P extends string>(path: P, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

// ?open=<id> opens that interview card (links from Applications)
const interviewsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/interviews",
  component: InterviewsPage,
  validateSearch: (s: Record<string, unknown>): { open?: number } => ({
    open: Number(s.open) || undefined,
  }),
});

// ?tab=quran keeps the open tab across reloads
const islamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/islam",
  component: IslamPage,
  validateSearch: (s: Record<string, unknown>): { tab?: IslamTab } => ({
    tab: ISLAM_TABS.find((t) => t === s.tab),
  }),
});

// Metrics and Productivity now live on the Habits page; keep old links working
const moved = (path: string, hash?: string) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path,
    beforeLoad: () => {
      throw redirect({ to: "/habits", hash });
    },
  });

// The calendar was removed; old links land on Notes
const gone = (path: string, to: string) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path,
    beforeLoad: () => {
      throw redirect({ to });
    },
  });

const routeTree = rootRoute.addChildren([
  page("/", TodayPage),
  page("/notes", NotesPage),
  page("/library", LibraryPage),
  gone("/calendar", "/notes"),
  moved("/metrics"),
  page("/habits", HabitsPage),
  page("/tasks", ProjectsPage),
  page("/tasks/$boardId", BoardPage),
  page("/education", EducationPage),
  page("/health", HealthPage),
  page("/finance", FinancePage),
  islamRoute,
  moved("/productivity", "focus"),
  page("/applications", ApplicationsPage),
  interviewsRoute,
  page("/scripts", ScriptsPage),
  page("/prep", PrepPage),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
