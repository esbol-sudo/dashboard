import { ExternalLink, FileDown, Loader2, Paintbrush, RotateCcw } from "lucide-react";

import {
  isBusy,
  useGoogleStatus,
  useRestyleResume,
  useResume,
  useRetryResume,
} from "@/api/resumes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

import { STATUS_LABEL } from "./status";

export function ResumeSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const q = useResume(id);
  const retry = useRetryResume();
  const restyle = useRestyleResume();
  const google = useGoogleStatus();
  const r = q.data;
  const rep = r?.report;

  return (
    <Sheet open={id !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-3xl">
        <SheetHeader className="border-b">
          <SheetTitle className="pr-6">
            {r
              ? `${r.job_title ?? "Resume"}${r.job_company ? `, ${r.job_company}` : ""}`
              : "Resume"}
          </SheetTitle>
          <SheetDescription>
            {r
              ? `${STATUS_LABEL[r.status] ?? r.status}${r.model ? ` · ${r.model}` : ""}${r.cost_usd ? ` · $${r.cost_usd.toFixed(3)}` : ""}`
              : " "}
          </SheetDescription>
          {r && (
            <div className="flex flex-wrap gap-2 pt-1">
              {r.doc_url && (
                <Button asChild size="sm">
                  <a href={r.doc_url} target="_blank" rel="noreferrer">
                    Google Doc <ExternalLink />
                  </a>
                </Button>
              )}
              {r.pdf_url && (
                <Button asChild size="sm" variant="outline">
                  <a href={r.pdf_url} target="_blank" rel="noreferrer">
                    PDF <FileDown />
                  </a>
                </Button>
              )}
              {!isBusy(r.status) &&
                (r.status === "error" || (!r.doc_url && google.data?.connected)) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => retry.mutate(r.id)}
                    disabled={retry.isPending}
                  >
                    <RotateCcw /> {r.status === "error" ? "Retry" : "Upload to Google"}
                  </Button>
                )}
              {r.status === "done" && r.html && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Re-render with the style from the Master resume tab (no new Claude call)"
                  onClick={() => restyle.mutate(r.id)}
                  disabled={restyle.isPending}
                >
                  <Paintbrush /> Apply current style
                </Button>
              )}
            </div>
          )}
        </SheetHeader>

        <div className="grid gap-4 overflow-y-auto p-4">
          {!r ? (
            <Skeleton className="h-64" />
          ) : isBusy(r.status) ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {STATUS_LABEL[r.status]}…
            </div>
          ) : null}

          {r?.error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {r.error}
            </p>
          )}

          {rep && (
            <section className="grid gap-3 rounded-lg border p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Job keyword coverage</span>
                <span className="tabular-nums">
                  {Math.round(rep.coverage * 100)}% · {rep.words} words
                </span>
              </div>
              <Progress value={rep.coverage * 100} aria-label="Keyword coverage" />
              <div className="flex flex-wrap gap-1">
                {rep.present.map((k) => (
                  <Badge key={k} variant="secondary" className="font-normal">
                    ✓ {k}
                  </Badge>
                ))}
                {rep.absent.map((k) => (
                  <Badge key={k} variant="outline" className="font-normal text-muted-foreground">
                    ✗ {k}
                  </Badge>
                ))}
              </div>
              {rep.missing_from_experience.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  Not in your experience (left out rather than invented):{" "}
                  {rep.missing_from_experience.join(", ")}
                </p>
              )}
              {rep.warnings.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted-foreground">
                    Validator fixes: {rep.warnings.length}
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                    {rep.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}

          {r?.html && (
            <iframe
              title="Resume preview"
              sandbox=""
              srcDoc={r.html}
              className="h-[70svh] w-full rounded-lg border bg-white"
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
