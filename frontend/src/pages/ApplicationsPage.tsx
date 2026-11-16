import { LayoutGrid, Plus, Search, Table2 } from "lucide-react";
import { useMemo, useState } from "react";

import type { AppStatus } from "@/api/client";
import { useApplications, useAppStats } from "@/api/applications";
import { EmptyState, PageHeader } from "@/components/common";
import { Analytics } from "@/components/applications/Analytics";
import { AppBoard } from "@/components/applications/AppBoard";
import { AppDialog } from "@/components/applications/AppDialog";
import { AppTable } from "@/components/applications/AppTable";
import { NewAppDialog } from "@/components/applications/NewAppDialog";
import { APP_STATUSES } from "@/components/applications/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const CLOSED: AppStatus[] = ["rejected", "ghosted"];

/** Remember small view preferences per browser (safe if storage is unavailable). */
function usePref<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      return (localStorage.getItem(key) as T) || fallback;
    } catch {
      return fallback;
    }
  });
  return [
    v,
    (next: T) => {
      setV(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        /* private mode: keep it in memory */
      }
    },
  ];
}

export function ApplicationsPage() {
  const apps = useApplications();
  const stats = useAppStats();
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = usePref<"board" | "table">("apps.view", "board");
  const [closed, setClosed] = usePref<"show" | "hide">("apps.closed", "show");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = apps.data ?? [];
    if (!q) return list;
    return list.filter((a) =>
      [a.company, a.title, a.location, a.contact_name, a.notes, a.next_action]
        .filter(Boolean)
        .some((f) => f!.toLowerCase().includes(q)),
    );
  }, [apps.data, query]);

  const statuses = APP_STATUSES.map((s) => s.id).filter(
    (s) => closed === "show" || !CLOSED.includes(s),
  );
  const visible = closed === "show" ? filtered : filtered.filter((a) => !CLOSED.includes(a.status));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Applications"
        description="Drag cards between stages. With no movement for 21 days an application moves to “No response” on its own."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus /> Add manually
          </Button>
        }
      />
      <Tabs defaultValue="board">
        <TabsList>
          <TabsTrigger value="board">
            Pipeline {apps.data ? `(${apps.data.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="stats">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="board" className="mt-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search company, role, notes…"
                aria-label="Search applications"
                className="pl-8"
              />
            </div>
            {query && (
              <span className="text-sm text-muted-foreground tabular-nums">
                {visible.length} of {apps.data?.length ?? 0}
              </span>
            )}
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={closed === "show"}
                onCheckedChange={(c) => setClosed(c ? "show" : "hide")}
              />
              <Label className="font-normal">Show rejected &amp; no response</Label>
            </label>
            <ToggleGroup
              type="single"
              variant="outline"
              value={view}
              onValueChange={(v) => v && setView(v as "board" | "table")}
              className="ml-auto"
            >
              <ToggleGroupItem value="board" aria-label="Board view" className="px-3">
                <LayoutGrid /> Board
              </ToggleGroupItem>
              <ToggleGroupItem value="table" aria-label="Table view" className="px-3">
                <Table2 /> Table
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          {apps.isPending ? (
            <Skeleton className="h-72" />
          ) : !apps.data?.length ? (
            <EmptyState>
              Nothing here yet. Click “Track” on a job in Jobs of the day, or add an application
              manually.
            </EmptyState>
          ) : query && !visible.length ? (
            <EmptyState>No applications match “{query}”.</EmptyState>
          ) : view === "table" ? (
            <AppTable apps={visible} onOpen={setOpen} />
          ) : (
            <AppBoard apps={visible} statuses={statuses} onOpen={setOpen} />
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
