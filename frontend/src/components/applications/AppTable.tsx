import { ArrowDown, ArrowUp, ExternalLink, FileText } from "lucide-react";
import { useMemo, useState } from "react";

import type { Application } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { fmtDay, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

import { APP_STATUSES, STATUS_LABEL } from "./status";

type SortKey =
  "company" | "title" | "status" | "applied_at" | "status_changed_at" | "next_action_at";

const STAGE_ORDER = Object.fromEntries(APP_STATUSES.map((s, i) => [s.id, i]));

function value(a: Application, key: SortKey): string | number {
  if (key === "status") return STAGE_ORDER[a.status];
  return (a[key] ?? "") as string;
}

type Sort = { key: SortKey; desc: boolean };

function Th({
  k,
  sort,
  onSort,
  children,
}: {
  k: SortKey;
  sort: Sort;
  onSort: (s: Sort) => void;
  children: string;
}) {
  return (
    <th className="px-3 py-2 text-left font-medium">
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        // text columns start A→Z, dates/stages start newest/furthest first
        onClick={() =>
          onSort({ key: k, desc: sort.key === k ? !sort.desc : k !== "company" && k !== "title" })
        }
      >
        {children}
        {sort.key === k &&
          (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </th>
  );
}

/** Every application on one screen: sortable, click a row to open it. */
export function AppTable({ apps, onOpen }: { apps: Application[]; onOpen: (id: number) => void }) {
  const [sort, setSort] = useState<Sort>({
    key: "status_changed_at",
    desc: true,
  });
  const today = todayISO();

  const rows = useMemo(() => {
    const out = [...apps].sort((x, y) => {
      const a = value(x, sort.key);
      const b = value(y, sort.key);
      if (a === b) return 0;
      if (a === "") return 1; // empty values always last
      if (b === "") return -1;
      return (a < b ? -1 : 1) * (sort.desc ? -1 : 1);
    });
    return out;
  }, [apps, sort]);

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[860px] text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <Th k="company" sort={sort} onSort={setSort}>
              Company
            </Th>
            <Th k="title" sort={sort} onSort={setSort}>
              Role
            </Th>
            <Th k="status" sort={sort} onSort={setSort}>
              Stage
            </Th>
            <Th k="applied_at" sort={sort} onSort={setSort}>
              Applied
            </Th>
            <Th k="status_changed_at" sort={sort} onSort={setSort}>
              Last update
            </Th>
            <Th k="next_action_at" sort={sort} onSort={setSort}>
              Next step
            </Th>
            <th className="px-3 py-2 text-left font-medium">Links</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => {
            const due = a.next_action_at;
            const overdue =
              due !== null && due < today && !["rejected", "ghosted"].includes(a.status);
            return (
              <tr
                key={a.id}
                className="cursor-pointer border-t hover:bg-muted/40"
                onClick={() => onOpen(a.id)}
              >
                <td className="px-3 py-2 font-medium">{a.company}</td>
                <td className="max-w-80 truncate px-3 py-2" title={a.title}>
                  {a.title}
                </td>
                <td className="px-3 py-2">
                  <Badge
                    variant={["rejected", "ghosted"].includes(a.status) ? "outline" : "secondary"}
                  >
                    {STATUS_LABEL[a.status]}
                  </Badge>
                </td>
                <td className="px-3 py-2 text-muted-foreground tabular-nums">
                  {a.applied_at ? fmtDay(a.applied_at) : "—"}
                </td>
                <td className="px-3 py-2 text-muted-foreground tabular-nums">
                  {fmtDay(a.status_changed_at.slice(0, 10))}
                </td>
                <td className={cn("px-3 py-2", overdue && "font-medium text-destructive")}>
                  {due ? (
                    <span title={a.next_action ?? undefined}>
                      {fmtDay(due)}
                      {a.next_action && (
                        <span className="text-muted-foreground"> · {a.next_action}</span>
                      )}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                  <span className="flex gap-2 text-muted-foreground">
                    {a.url && (
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                        title="Job posting"
                        className="hover:text-foreground"
                      >
                        <ExternalLink className="size-4" />
                      </a>
                    )}
                    {a.resume_doc_url && (
                      <a
                        href={a.resume_doc_url}
                        target="_blank"
                        rel="noreferrer"
                        title="Resume"
                        className="hover:text-foreground"
                      >
                        <FileText className="size-4" />
                      </a>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
