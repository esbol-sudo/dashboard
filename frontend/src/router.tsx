import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";

import { AppLayout } from "@/components/layout/AppLayout";
import { ApplicationsPage } from "@/pages/ApplicationsPage";
import { HabitsPage } from "@/pages/HabitsPage";
import { JobsPage } from "@/pages/JobsPage";
import { MetricsPage } from "@/pages/MetricsPage";
import { ResumesPage } from "@/pages/ResumesPage";
import { TasksPage } from "@/pages/TasksPage";
import { TodayPage } from "@/pages/TodayPage";

const rootRoute = createRootRoute({
  component: AppLayout,
  notFoundComponent: () => <p className="text-muted-foreground">Страница не найдена.</p>,
});

const page = <P extends string>(path: P, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

const routeTree = rootRoute.addChildren([
  page("/", TodayPage),
  page("/metrics", MetricsPage),
  page("/habits", HabitsPage),
  page("/tasks", TasksPage),
  page("/jobs", JobsPage),
  page("/resumes", ResumesPage),
  page("/applications", ApplicationsPage),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
