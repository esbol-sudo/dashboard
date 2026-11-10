import { Plus } from "lucide-react";
import { useState } from "react";

import { useApplications, useAppStats } from "@/api/applications";
import { EmptyState, PageHeader } from "@/components/common";
import { Analytics } from "@/components/applications/Analytics";
import { AppBoard } from "@/components/applications/AppBoard";
import { AppDialog } from "@/components/applications/AppDialog";
import { NewAppDialog } from "@/components/applications/NewAppDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ApplicationsPage() {
  const apps = useApplications();
  const stats = useAppStats();
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Отклики"
        description="Перетаскивайте карточки по этапам. Без движения 21 день отклик сам уходит в «Нет ответа»."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus /> Вручную
          </Button>
        }
      />
      <Tabs defaultValue="board">
        <TabsList>
          <TabsTrigger value="board">Доска {apps.data ? `(${apps.data.length})` : ""}</TabsTrigger>
          <TabsTrigger value="stats">Аналитика</TabsTrigger>
        </TabsList>
        <TabsContent value="board" className="mt-4">
          {apps.isPending ? (
            <Skeleton className="h-72" />
          ) : !apps.data?.length ? (
            <EmptyState>
              Пока пусто. Нажмите «В трекер» у вакансии на странице «Вакансии дня» или добавьте
              отклик вручную.
            </EmptyState>
          ) : (
            <AppBoard apps={apps.data} onOpen={setOpen} />
          )}
        </TabsContent>
        <TabsContent value="stats" className="mt-4">
          {stats.data ? <Analytics stats={stats.data} /> : <Skeleton className="h-72" />}
        </TabsContent>
      </Tabs>
      <AppDialog id={open} onClose={() => setOpen(null)} />
      {adding && <NewAppDialog onClose={() => setAdding(false)} />}
    </div>
  );
}
