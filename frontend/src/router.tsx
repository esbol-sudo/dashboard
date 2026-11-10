import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";

import { AppLayout } from "@/components/layout/AppLayout";
import { Placeholder } from "@/pages/Placeholder";

const rootRoute = createRootRoute({
  component: AppLayout,
  notFoundComponent: () => <p className="text-muted-foreground">Страница не найдена.</p>,
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => (
    <Placeholder
      title="Dashboard"
      description="Сегодня: задачи, привычки и метрики."
      phase="Фаза 1"
      items={[
        "Быстрый ввод метрик за день и графики за 7/30/90 дней",
        "Чек-лист привычек, streak и heatmap",
        "Канбан задач с drag-n-drop",
        "Виджеты: вакансии дня и воронка откликов",
      ]}
    />
  ),
});

const jobsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/jobs",
  component: () => (
    <Placeholder
      title="Вакансии дня"
      description="Около 15 лучших вакансий в день по вашему профилю."
      phase="Фаза 2"
      items={[
        "Сбор с hh, Greenhouse, Lever, Ashby, RemoteOK и других",
        "Фильтры, дедупликация, оценка соответствия резюме",
        "Действия: сгенерировать резюме, в трекер, скрыть",
      ]}
    />
  ),
});

const resumesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/resumes",
  component: () => (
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
  ),
});

const applicationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/applications",
  component: () => (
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
  ),
});

const routeTree = rootRoute.addChildren([
  dashboardRoute,
  jobsRoute,
  resumesRoute,
  applicationsRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
