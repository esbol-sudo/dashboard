import { BookOpenCheck, ChevronDown, RotateCcw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import type { PrepMark, PrepQuestion } from "@/api/client";
import { useMarkQuestion, usePrepBank } from "@/api/prep";
import { EmptyState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

type Filter = "all" | "new" | "review" | "known";
const ALL = "all";

/** Markdown with the app's own typography (no prose plugin). */
function Answer({ text }: { text: string }) {
  return (
    <div className="grid gap-3 text-sm leading-relaxed [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.85em] [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
      <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
    </div>
  );
}

function QuestionItem({ q }: { q: PrepQuestion }) {
  const [open, setOpen] = useState(false);
  const mark = useMarkQuestion();
  const set = (status: PrepMark | null) => mark.mutate({ question_id: q.id, status });

  return (
    <li className="rounded-lg border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-3 p-3 text-left"
      >
        <ChevronDown
          className={cn("mt-0.5 size-4 shrink-0 transition-transform", !open && "-rotate-90")}
        />
        <span className="flex-1 font-medium">{q.question}</span>
        {q.status && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs",
              q.status === "known"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
            )}
          >
            {q.status === "known" ? "Known" : "Review"}
          </span>
        )}
      </button>
      {open && (
        <div className="grid gap-4 border-t px-4 py-3 sm:pl-10">
          <Answer text={q.answer} />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={q.status === "known" ? "default" : "outline"}
              onClick={() => set(q.status === "known" ? null : "known")}
            >
              <BookOpenCheck /> I know this
            </Button>
            <Button
              size="sm"
              variant={q.status === "review" ? "default" : "outline"}
              onClick={() => set(q.status === "review" ? null : "review")}
            >
              <RotateCcw /> Review later
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

export function PrepPage() {
  const bank = usePrepBank();
  const [category, setCategory] = useState<string>(ALL);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const all = useMemo(() => bank.data?.flatMap((c) => c.questions) ?? [], [bank.data]);
  const known = all.filter((q) => q.status === "known").length;

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (bank.data ?? [])
      .filter((c) => category === ALL || c.id === category)
      .map((c) => ({
        ...c,
        questions: c.questions.filter(
          (x) =>
            (filter === "all" || (filter === "new" ? x.status === null : x.status === filter)) &&
            (!q || x.question.toLowerCase().includes(q) || x.answer.toLowerCase().includes(q)),
        ),
      }))
      .filter((c) => c.questions.length > 0);
  }, [bank.data, category, filter, query]);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Interview prep"
        description="DevOps / SRE questions with detailed answers. Open a question, answer it out loud first, then compare."
      />

      {bank.isLoading ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <div className="grid gap-2">
            <div className="flex justify-between text-sm">
              <span>
                Known <b className="tabular-nums">{known}</b> of {all.length}
              </span>
              <span className="text-muted-foreground">
                to review: {all.filter((q) => q.status === "review").length}
              </span>
            </div>
            <Progress value={all.length ? (known / all.length) * 100 : 0} />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[{ id: ALL, title: "All" }, ...(bank.data ?? [])].map((c) => {
              const qs =
                c.id === ALL ? all : (bank.data?.find((x) => x.id === c.id)?.questions ?? []);
              const k = qs.filter((q) => q.status === "known").length;
              return (
                <Button
                  key={c.id}
                  size="sm"
                  variant={category === c.id ? "default" : "outline"}
                  onClick={() => setCategory(c.id)}
                >
                  {c.title}
                  <span className="text-xs tabular-nums opacity-70">
                    {k}/{qs.length}
                  </span>
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search questions and answers"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={filter}
              onValueChange={(v) => v && setFilter(v as Filter)}
            >
              <ToggleGroupItem value="all">All</ToggleGroupItem>
              <ToggleGroupItem value="new">Not marked</ToggleGroupItem>
              <ToggleGroupItem value="review">Review</ToggleGroupItem>
              <ToggleGroupItem value="known">Known</ToggleGroupItem>
            </ToggleGroup>
          </div>

          {sections.length === 0 ? (
            <EmptyState>No questions match.</EmptyState>
          ) : (
            sections.map((c) => (
              <section key={c.id} className="grid gap-2">
                <h2 className="text-lg font-semibold">{c.title}</h2>
                <ul className="grid gap-2">
                  {c.questions.map((q) => (
                    <QuestionItem key={q.id} q={q} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
