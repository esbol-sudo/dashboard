import { CheckCircle2, Loader2, RefreshCw, SlidersHorizontal, XCircle } from "lucide-react";
import { useState } from "react";

import type { FetchRun, JobCard } from "@/api/client";
import { useDigest, useJobList, useJobProfile, useLatestRun, useRefreshJobs } from "@/api/jobs";
import { EmptyState, PageHeader } from "@/components/common";
import { JobCardView } from "@/components/jobs/JobCard";
import { JobSheet } from "@/components/jobs/JobSheet";
import { ProfileDialog } from "@/components/jobs/ProfileDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtDayLong } from "@/lib/dates";
import { ago } from "@/lib/jobFormat";

type Tab = "today" | "matched" | "saved" | "hidden" | "rejected";

function RunStatus({ run }: { run: FetchRun | null | undefined }) {
  if (!run) return <span>No fetch yet</span>;
  if (run.status === "running")
    return (
      <span className="inline-flex items-center gap-1.5">
        <Loader2 className="size-3.5 animate-spin" /> Fetching jobs…
      </span>
    );
  const sources = (run.stats?.sources ?? {}) as Record<
    string,
    { scanned: number; boards_failed: string[] }
  >;
  const scanned = Object.values(sources).reduce((a, s) => a + (s.scanned ?? 0), 0);
  const failed = Object.values(sources).flatMap((s) => s.boards_failed ?? []);
  const Icon = run.status === "error" ? XCircle : CheckCircle2;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Icon className="size-3.5" />
      Last fetch {ago(run.finished_at ?? run.started_at)}
      {scanned > 0 && <>: {scanned.toLocaleString("en-US")} scanned</>}
      {run.status === "error" && <span className="text-destructive">: error ({run.error})</span>}
      {failed.length > 0 && <span>, unavailable boards: {failed.length}</span>}
    </span>
  );
}

function JobGrid({
  jobs,
  loading,
  empty,
  onOpen,
}: {
  jobs: JobCard[] | undefined;
  loading: boolean;
  empty: string;
  onOpen: (id: number) => void;
}) {
  if (loading)
    return (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-44" />
        ))}
      </div>
    );
  if (!jobs?.length) return <EmptyState>{empty}</EmptyState>;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {jobs.map((j) => (
        <JobCardView key={j.id} job={j} onOpen={onOpen} />
      ))}
    </div>
  );
}

export function JobsPage() {
  const [tab, setTab] = useState<Tab>("today");
  const [open, setOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);

  const digest = useDigest();
  const matched = useJobList("matched", tab === "matched");
  const saved = useJobList("saved");
  const hidden = useJobList("hidden", tab === "hidden");
  const rejected = useJobList("rejected", tab === "rejected");
  const profile = useJobProfile();
  const run = useLatestRun();
  const refresh = useRefreshJobs();
  const running = run.data?.status === "running" || refresh.isPending;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Jobs of the day"
        description={<RunStatus run={run.data} />}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)} disabled={!profile.data}>
              <SlidersHorizontal /> Profile
            </Button>
            <Button onClick={() => refresh.mutate()} disabled={running}>
              <RefreshCw className={running ? "animate-spin" : undefined} /> Refresh
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="today">
            Today {digest.data ? `(${digest.data.items.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="matched">All matches</TabsTrigger>
          <TabsTrigger value="saved">Saved {saved.data ? `(${saved.data.total})` : ""}</TabsTrigger>
          <TabsTrigger value="hidden">Hidden</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
        </TabsList>

        <TabsContent value="today" className="mt-4 flex flex-col gap-3">
          {digest.data && (
            <p className="text-sm text-muted-foreground">
              Picks for <span className="capitalize">{fmtDayLong(digest.data.day)}</span>. Each job
              appears here once; new picks arrive every morning around 6:00 Austin time.
            </p>
          )}
          <JobGrid
            jobs={digest.data?.items}
            loading={digest.isPending}
            empty="No picks for today yet. Click Refresh to fetch jobs now."
            onOpen={setOpen}
          />
        </TabsContent>
        <TabsContent value="matched" className="mt-4">
          <JobGrid
            jobs={matched.data?.items}
            loading={matched.isPending}
            empty="No jobs pass the filters. Try relaxing the profile."
            onOpen={setOpen}
          />
        </TabsContent>
        <TabsContent value="saved" className="mt-4">
          <JobGrid
            jobs={saved.data?.items}
            loading={saved.isPending}
            empty="No saved jobs."
            onOpen={setOpen}
          />
        </TabsContent>
        <TabsContent value="hidden" className="mt-4">
          <JobGrid
            jobs={hidden.data?.items}
            loading={hidden.isPending}
            empty="No hidden jobs."
            onOpen={setOpen}
          />
        </TabsContent>
        <TabsContent value="rejected" className="mt-4 flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            What the filters rejected and why. If good jobs end up here, adjust the profile.
          </p>
          <JobGrid
            jobs={rejected.data?.items}
            loading={rejected.isPending}
            empty="Nothing rejected."
            onOpen={setOpen}
          />
        </TabsContent>
      </Tabs>

      <JobSheet id={open} onClose={() => setOpen(null)} />
      {editing && profile.data && (
        <ProfileDialog profile={profile.data} onClose={() => setEditing(false)} />
      )}
    </div>
  );
}
