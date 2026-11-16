import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Building2,
  ExternalLink,
  EyeOff,
  FileText,
  KanbanSquare,
  Loader2,
  MapPin,
  RotateCcw,
} from "lucide-react";

import type { JobCard as Job } from "@/api/client";
import { useCreateApplication } from "@/api/applications";
import type { AppStatus } from "@/api/client";
import { STATUS_LABEL } from "@/components/applications/status";
import { useSetJobState } from "@/api/jobs";
import { isBusy, useGenerateResume, useResumes } from "@/api/resumes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";

import { ago, fmtSalary } from "@/lib/jobFormat";
import { cn } from "@/lib/utils";

const WORKPLACE: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
  unknown: "Format not stated",
};

/** Generate an ATS resume for this job, or show the one already made. */
function ResumeButton({ jobId }: { jobId: number }) {
  const resumes = useResumes();
  const generate = useGenerateResume();
  const latest = resumes.data?.find((r) => r.job_id === jobId);
  if (latest && isBusy(latest.status))
    return (
      <Button size="sm" variant="ghost" disabled>
        <Loader2 className="animate-spin" /> Resume…
      </Button>
    );
  if (latest?.status === "done")
    return latest.doc_url ? (
      <Button asChild size="sm" variant="ghost">
        <a href={latest.doc_url} target="_blank" rel="noreferrer">
          <FileText /> Resume ↗
        </a>
      </Button>
    ) : (
      <Button asChild size="sm" variant="ghost">
        <Link to="/resumes">
          <FileText /> Resume ready
        </Link>
      </Button>
    );
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => generate.mutate(jobId)}
      disabled={generate.isPending}
    >
      <FileText /> {latest?.status === "error" ? "Retry resume" : "Resume"}
    </Button>
  );
}

/** Put the job on the application board (removes it from future digests). */
function TrackButton({ job }: { job: Job }) {
  const create = useCreateApplication();
  if (job.tracked_status)
    return (
      <Button
        asChild
        size="sm"
        variant="ghost"
        title="This role is already in your application tracker"
      >
        <Link to="/applications">
          <KanbanSquare /> In tracker:{" "}
          {STATUS_LABEL[job.tracked_status as AppStatus] ?? job.tracked_status}
        </Link>
      </Button>
    );
  if (job.status === "applied")
    return (
      <Button asChild size="sm" variant="ghost">
        <Link to="/applications">
          <KanbanSquare /> Tracked
        </Link>
      </Button>
    );
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => create.mutate({ job_id: job.id })}
      disabled={create.isPending}
    >
      <KanbanSquare /> Track
    </Button>
  );
}

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) return null;
  return (
    <span
      className="inline-flex h-7 min-w-11 items-center justify-center rounded-md border bg-muted px-2 text-sm font-semibold tabular-nums"
      title="Profile match score, 0–100"
    >
      {Math.round(score)}
    </span>
  );
}

export function JobCardView({ job, onOpen }: { job: Job; onOpen: (id: number) => void }) {
  const setState = useSetJobState();
  const salary = fmtSalary(job);
  const set = (status: Job["status"]) => setState.mutate({ id: job.id, status });

  return (
    <article
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 transition-shadow hover:shadow-sm",
        job.status === "hidden" && "opacity-60",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpen(job.id)}
            className="text-left leading-snug font-medium hover:underline"
          >
            {job.title}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="size-3.5" /> {job.company}
            </span>
            {job.location && (
              <span className="inline-flex max-w-full items-center gap-1 truncate">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">{job.location}</span>
              </span>
            )}
          </div>
        </div>
        <ScoreBadge score={job.score} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">{WORKPLACE[job.workplace] ?? job.workplace}</Badge>
        {salary && (
          <Badge variant="outline" className="tabular-nums">
            {salary}
          </Badge>
        )}
        {job.posted_at && (
          <span className="text-xs text-muted-foreground">posted {ago(job.posted_at)}</span>
        )}
        <span className="text-xs text-muted-foreground">· {job.source}</span>
      </div>

      {(job.reasons.length > 0 || job.flags.length > 0 || job.reject_reason) && (
        <ul className="flex flex-wrap gap-1.5 text-xs">
          {job.reject_reason && (
            <li className="rounded-md bg-destructive/10 px-2 py-0.5 text-destructive">
              rejected: {job.reject_reason}
            </li>
          )}
          {job.reasons.map((r) => (
            <li key={r} className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground">
              {r}
            </li>
          ))}
          {job.flags.map((f) => (
            <li
              key={f}
              className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-muted-foreground"
            >
              <AlertTriangle className="size-3" /> {f}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-1 border-t pt-3">
        <Button asChild size="sm">
          <a href={job.url} target="_blank" rel="noreferrer">
            Open <ExternalLink />
          </a>
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onOpen(job.id)}>
          Details
        </Button>
        <ResumeButton jobId={job.id} />
        <TrackButton job={job} />
        <div className="ml-auto flex gap-1">
          {job.status === "saved" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => set(null)}
              aria-label="Remove from saved"
            >
              <BookmarkCheck /> Saved
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => set("saved")}>
              <Bookmark /> Save
            </Button>
          )}
          {job.status === "hidden" ? (
            <Button size="sm" variant="ghost" onClick={() => set(null)}>
              <RotateCcw /> Restore
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => set("hidden")} aria-label="Hide">
              <EyeOff /> Hide
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
