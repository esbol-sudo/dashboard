import { Check, Copy, Pencil, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import type { Script, ScriptCategory } from "@/api/client";
import { useDeleteScript, useSaveScript, useScripts } from "@/api/scripts";
import { EmptyState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

const CATEGORIES: { id: ScriptCategory; label: string; group: "Write" | "Interview" }[] = [
  { id: "recruiter", label: tr("Recruiter messages"), group: "Write" },
  { id: "application", label: tr("Application answers"), group: "Write" },
  { id: "screening", label: `1 · ${tr("Recruiter screen")}`, group: "Interview" },
  { id: "hiring_manager", label: `2 · ${tr("Hiring manager")}`, group: "Interview" },
  { id: "technical", label: `3 · ${tr("Technical")}`, group: "Interview" },
  { id: "behavioral", label: `4 · ${tr("Behavioral")}`, group: "Interview" },
  { id: "final", label: `5 · ${tr("Final round")}`, group: "Interview" },
  { id: "offer", label: `6 · ${tr("Offer")}`, group: "Interview" },
];

const PH = /\{\{(\w+)\}\}/g;
// placeholder values, remembered in this browser
const MANUAL_KEY = "lifeos.scripts.manual";

const placeholders = (text: string) => [...new Set([...text.matchAll(PH)].map((m) => m[1]))];
const fill = (text: string, values: Record<string, string>) =>
  text.replace(PH, (m, k: string) => values[k]?.trim() || m);
const humanize = (k: string) => k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function loadManual(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(MANUAL_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function CopyButton({ text, label = tr("Copy") }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        toast.success(tr("Copied"));
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check /> : <Copy />} {label}
    </Button>
  );
}

function ScriptDialog({
  script,
  category,
  open,
  onOpenChange,
}: {
  script: Script | null;
  category: ScriptCategory;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const save = useSaveScript();
  const del = useDeleteScript();
  const [title, setTitle] = useState(script?.title ?? "");
  const [body, setBody] = useState(script?.body ?? "");
  const [cat, setCat] = useState<ScriptCategory>(script?.category ?? category);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(
              { id: script?.id ?? null, body: { title, body, category: cat } },
              { onSuccess: () => onOpenChange(false) },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{script ? tr("Edit script") : tr("New script")}</DialogTitle>
            <DialogDescription>
              {tr(
                "Use {{placeholders}} such as {{company}}, {{role}}, {{first_name}}, {{target_salary}}; [brackets] are notes to replace by hand.",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
            <div className="grid gap-2">
              <Label htmlFor="s-title">{tr("Title")}</Label>
              <Input
                id="s-title"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label>{tr("Category")}</Label>
              <Select value={cat} onValueChange={(v) => setCat(v as ScriptCategory)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="s-body">{tr("Text")}</Label>
            <Textarea
              id="s-body"
              required
              rows={14}
              className="font-mono text-xs"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {script ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  if (confirm(tr("Delete “{0}”?", script.title))) {
                    del.mutate(script.id, { onSuccess: () => onOpenChange(false) });
                  }
                }}
              >
                {tr("Delete")}
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={save.isPending}>
              {tr("Save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ScriptsPage() {
  const scripts = useScripts();
  const [category, setCategory] = useState<ScriptCategory>("screening");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [manual, setManual] = useState<Record<string, string>>(loadManual);
  const [editing, setEditing] = useState<Script | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (scripts.data ?? []).filter(
      (s) =>
        s.category === category &&
        (!q || s.title.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)),
    );
  }, [scripts.data, category, query]);

  const selected = list.find((s) => s.id === selectedId) ?? list[0] ?? null;
  const values = manual;
  const keys = selected ? placeholders(selected.title + selected.body) : [];
  const filled = selected ? fill(selected.body, values) : "";

  const setManualValue = (k: string, v: string) => {
    const next = { ...manual, [k]: v };
    setManual(next);
    try {
      localStorage.setItem(MANUAL_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: keep in memory */
    }
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title={tr("Scripts")}
        description={tr(
          "Ready-to-send messages and talk tracks for every interview stage: recruiter screen, hiring manager, technical, behavioral, final round and offer. Fill a placeholder once and it is remembered.",
        )}
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus /> {tr("Script")}
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="grid w-full gap-2">
          {(["Interview", "Write"] as const).map((g) => (
            <div key={g} className="flex flex-wrap items-center gap-1.5">
              <span className="w-20 text-xs font-medium text-muted-foreground uppercase">
                {g === "Interview" ? tr("Stages") : tr("Messages")}
              </span>
              {CATEGORIES.filter((c) => c.group === g).map((c) => (
                <Button
                  key={c.id}
                  size="sm"
                  variant={category === c.id ? "default" : "outline"}
                  className="rounded-full"
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </Button>
              ))}
            </div>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={tr("Search scripts")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {scripts.isLoading ? (
        <Skeleton className="h-96" />
      ) : list.length === 0 ? (
        <EmptyState>
          {query ? tr("No scripts match your search.") : tr("No scripts here.")}
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(240px,320px)_1fr]">
          <ul className="grid content-start gap-1">
            {list.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={cn(
                    "w-full rounded-md px-3 py-2 text-left text-sm hover:bg-accent",
                    selected?.id === s.id && "bg-accent font-medium",
                  )}
                >
                  {fill(s.title, values)}
                </button>
              </li>
            ))}
          </ul>

          {selected && (
            <section className="grid content-start gap-4 rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-semibold">{fill(selected.title, values)}</h2>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(selected);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil /> {tr("Edit")}
                  </Button>
                  <CopyButton text={filled} />
                </div>
              </div>

              {keys.length > 0 && (
                <div className="grid gap-3 rounded-md bg-muted/50 p-3 sm:grid-cols-2">
                  {keys.map((k) => (
                    <div key={k} className="grid gap-1">
                      <Label htmlFor={`ph-${k}`} className="text-xs">
                        {humanize(k)}
                      </Label>
                      <Input
                        id={`ph-${k}`}
                        className="h-8"
                        value={manual[k] ?? ""}
                        onChange={(e) => setManualValue(k, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              )}

              <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap">
                {filled.split(PH).map((part, i) =>
                  i % 2 ? (
                    <mark key={i} className="rounded bg-amber-200/60 px-0.5 dark:bg-amber-500/30">
                      {`{{${part}}}`}
                    </mark>
                  ) : (
                    part
                  ),
                )}
              </pre>
            </section>
          )}
        </div>
      )}

      <ScriptDialog
        key={`${editing?.id ?? "new"}-${dialogOpen}`}
        script={editing}
        category={category}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}
