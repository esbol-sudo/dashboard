import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";

import { AppLayout } from "@/components/layout/AppLayout";
import { CalendarPage } from "@/pages/CalendarPage";
import { ApplicationsPage } from "@/pages/ApplicationsPage";
import { HabitsPage } from "@/pages/HabitsPage";
import { JobsPage } from "@/pages/JobsPage";
import { MetricsPage } from "@/pages/MetricsPage";
import { PrepPage } from "@/pages/PrepPage";
import { ProductivityPage } from "@/pages/ProductivityPage";
import { ResumesPage } from "@/pages/ResumesPage";
import { ScriptsPage } from "@/pages/ScriptsPage";
import { TasksPage } from "@/pages/TasksPage";
import { TodayPage } from "@/pages/TodayPage";

const rootRoute = createRootRoute({
  component: AppLayout,
  notFoundComponent: () => <p className="text-muted-foreground">Page not found.</p>,
});

const page = <P extends string>(path: P, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

const routeTree = rootRoute.addChildren([
  page("/", TodayPage),
  page("/calendar", CalendarPage),
  page("/metrics", MetricsPage),
  page("/habits", HabitsPage),
  page("/tasks", TasksPage),
  page("/productivity", ProductivityPage),
  page("/jobs", JobsPage),
  page("/resumes", ResumesPage),
  page("/applications", ApplicationsPage),
  page("/scripts", ScriptsPage),
  page("/prep", PrepPage),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
