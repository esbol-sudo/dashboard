import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  GOOGLE_CONNECT_URL,
  isBusy,
  useDeleteResume,
  useDisconnectGoogle,
  useGoogleStatus,
  useMaster,
  useResumeConfig,
  useResumes,
} from "@/api/resumes";
import { EmptyState, PageHeader } from "@/components/common";
import { MasterEditor } from "@/components/resumes/MasterEditor";
import { ResumeSheet } from "@/components/resumes/ResumeSheet";
import { STATUS_LABEL } from "@/components/resumes/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ago } from "@/lib/jobFormat";

function SetupItem({
  ok,
  title,
  children,
}: {
  ok: boolean;
  title: string;
  children: React.ReactNode;
}) {
  const Icon = ok ? CheckCircle2 : AlertTriangle;
  return (
    <div className="flex items-start gap-3 rounded-lg border p-3">
      <Icon
        className={ok ? "mt-0.5 size-4 text-muted-foreground" : "mt-0.5 size-4 text-destructive"}
      />
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-medium">{title}</div>
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

function Setup({ hasMaster }: { hasMaster: boolean }) {
  const cfg = useResumeConfig();
  const g = useGoogleStatus();
  const disconnect = useDisconnectGoogle();
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <SetupItem ok={hasMaster} title="Мастер-резюме">
        {hasMaster ? "Заполнено." : "Заполните на вкладке «Мастер-резюме»."}
      </SetupItem>
      <SetupItem ok={!!cfg.data?.llm_configured} title={`Claude (${cfg.data?.model ?? "…"})`}>
        {cfg.data?.llm_configured
          ? "Ключ API задан."
          : "Добавьте ANTHROPIC_API_KEY в .env и перезапустите api и worker."}
      </SetupItem>
      <SetupItem ok={!!g.data?.connected} title="Google Drive">
        {!g.data ? (
          "…"
        ) : g.data.connected ? (
          <span className="flex flex-wrap items-center gap-x-2">
            {g.data.email}
            {g.data.folder_url && (
              <a
                className="inline-flex items-center gap-1 underline"
                href={g.data.folder_url}
                target="_blank"
                rel="noreferrer"
              >
                папка <ExternalLink className="size-3" />
              </a>
            )}
            <button type="button" className="underline" onClick={() => disconnect.mutate()}>
              отключить
            </button>
          </span>
        ) : g.data.configured ? (
          <a className="font-medium text-foreground underline" href={GOOGLE_CONNECT_URL}>
            Подключить Google Drive
          </a>
        ) : (
          "Нужен GOOGLE_CLIENT_ID / SECRET в .env. Без Google резюме доступны в приложении."
        )}
      </SetupItem>
    </div>
  );
}

function GeneratedList() {
  const list = useResumes();
  const del = useDeleteResume();
  const [open, setOpen] = useState<number | null>(null);

  if (list.isPending) return <Skeleton className="h-40" />;
  if (!list.data?.length)
    return (
      <EmptyState>
        Пока нет резюме. Откройте{" "}
        <Link to="/jobs" className="underline">
          Вакансии дня
        </Link>{" "}
        и нажмите «Резюме» у подходящей вакансии.
      </EmptyState>
    );
  return (
    <>
      <ul className="divide-y rounded-xl border">
        {list.data.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => setOpen(r.id)}
            >
              <div className="truncate font-medium hover:underline">{r.job_title ?? "Резюме"}</div>
              <div className="text-sm text-muted-foreground">
                {r.job_company} · {ago(r.created_at)}
              </div>
            </button>
            <Badge variant={r.status === "error" ? "destructive" : "secondary"} className="gap-1">
              {isBusy(r.status) && <Loader2 className="size-3 animate-spin" />}
              {STATUS_LABEL[r.status] ?? r.status}
            </Badge>
            {r.report && (
              <span
                className="text-sm text-muted-foreground tabular-nums"
                title="Покрытие ключевых слов"
              >
                {Math.round(r.report.coverage * 100)}%
              </span>
            )}
            <div className="flex gap-1">
              {r.doc_url && (
                <Button asChild size="sm" variant="outline">
                  <a href={r.doc_url} target="_blank" rel="noreferrer">
                    Doc
                  </a>
                </Button>
              )}
              {r.pdf_url && (
                <Button asChild size="sm" variant="outline">
                  <a href={r.pdf_url} target="_blank" rel="noreferrer">
                    PDF
                  </a>
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setOpen(r.id)}>
                Открыть
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Удалить запись"
                onClick={() =>
                  confirm("Удалить запись? Файлы в Google Drive останутся.") && del.mutate(r.id)
                }
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <ResumeSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}

export function ResumesPage() {
  const master = useMaster();
  const [tab, setTab] = useState("generated");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Резюме"
        description="ATS-резюме под каждую вакансию из ваших фактов, в Google Docs и PDF."
      />
      <Setup hasMaster={!!master.data} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="generated">Сгенерированные</TabsTrigger>
          <TabsTrigger value="master">Мастер-резюме</TabsTrigger>
        </TabsList>
        <TabsContent value="generated" className="mt-4">
          <GeneratedList />
        </TabsContent>
        <TabsContent value="master" className="mt-4">
          {master.isPending ? (
            <Skeleton className="h-96" />
          ) : (
            <MasterEditor initial={master.data ?? null} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
