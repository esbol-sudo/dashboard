import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";

import { AppLayout } from "@/components/layout/AppLayout";
import { HabitsPage } from "@/pages/HabitsPage";
import { JobsPage } from "@/pages/JobsPage";
import { MetricsPage } from "@/pages/MetricsPage";
import { Placeholder } from "@/pages/Placeholder";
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
  page("/resumes", () => (
    <Placeholder
      title="Резюме"
      description="ATS-резюме под вакансию с сохранением в Google Docs."
      phase="Фаза 3"
      items={[
        "Мастер-резюме как единственный источник фактов",
        "Генерация под вакансию без выдуманных фактов",
        "Google Doc и PDF в папке Resumes",
      ]}
    />
  )),
  page("/applications", () => (
    <Placeholder
      title="Отклики"
      description="Канбан откликов и воронка."
      phase="Фаза 4"
      items={[
        "Saved → Applied → Screening → Interview → Offer / Rejected",
        "Next action и напоминания, автоматический статус Ghosted",
        "Конверсия по этапам, источникам и версиям резюме",
      ]}
    />
  )),
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
