import { ExternalLink } from "lucide-react";

import { useJob } from "@/api/jobs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ago, fmtSalary } from "@/lib/jobFormat";

/** Side panel with the full job description. */
export function JobSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const job = useJob(id);
  const j = job.data;
  return (
    <Sheet open={id !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-xl">
        <SheetHeader className="border-b">
          <SheetTitle className="pr-6 text-lg leading-snug">{j?.title ?? "Вакансия"}</SheetTitle>
          <SheetDescription>
            {j ? `${j.company} · ${j.location ?? "локация не указана"}` : " "}
          </SheetDescription>
          {j && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {fmtSalary(j) && <Badge variant="outline">{fmtSalary(j)}</Badge>}
              {j.salary_text && (
                <span className="text-xs text-muted-foreground">{j.salary_text}</span>
              )}
              {j.posted_at && (
                <span className="text-xs text-muted-foreground">
                  опубликована {ago(j.posted_at)}
                </span>
              )}
              <Button asChild size="sm" className="ml-auto">
                <a href={j.url} target="_blank" rel="noreferrer">
                  Открыть и откликнуться <ExternalLink />
                </a>
              </Button>
            </div>
          )}
        </SheetHeader>
        <div className="overflow-y-auto p-4">
          {job.isPending ? (
            <div className="space-y-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : (
            <p className="text-sm leading-relaxed whitespace-pre-line">
              {j?.description ?? "Описание недоступно, откройте вакансию на сайте."}
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
