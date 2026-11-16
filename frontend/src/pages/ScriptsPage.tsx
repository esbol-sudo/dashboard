import { Check, Copy, Pencil, Plus, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useApplications } from "@/api/applications";
import type { Script, ScriptCategory } from "@/api/client";
import {
  useDeleteScript,
  useSaveScript,
  useScriptContext,
  useScripts,
  useTailorScript,
} from "@/api/scripts";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const CATEGORIES: { id: ScriptCategory; label: string }[] = [
  { id: "recruiter", label: "Recruiter messages" },
  { id: "application", label: "Application answers" },
  { id: "screening", label: "Screening call" },
];

const PH = /\{\{(\w+)\}\}/g;
const NONE = "none";
// values the app can't know; remembered in this browser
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

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        toast.success("Copied");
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
            <DialogTitle>{script ? "Edit script" : "New script"}</DialogTitle>
            <DialogDescription>
              Use {"{{placeholders}}"} such as {"{{company}}"}, {"{{role}}"}, {"{{first_name}}"},{" "}
              {"{{target_salary}}"}; [brackets] are notes to replace by hand.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
            <div className="grid gap-2">
              <Label htmlFor="s-title">Title</Label>
              <Input
                id="s-title"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label>Category</Label>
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
            <Label htmlFor="s-body">Text</Label>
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
                  if (confirm(`Delete “${script.title}”?`)) {
                    del.mutate(script.id, { onSuccess: () => onOpenChange(false) });
                  }
                }}
              >
                Delete
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ScriptsPage() {
  const scripts = useScripts();
  const apps = useApplications();
  const [category, setCategory] = useState<ScriptCategory>("recruiter");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [appId, setAppId] = useState<number | null>(null);
  const [manual, setManual] = useState<Record<string, string>>(loadManual);
  const [editing, setEditing] = useState<Script | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tailoredFor, setTailoredFor] = useState<{ key: string; text: string } | null>(null);
  const [note, setNote] = useState("");
  const ctx = useScriptContext(appId);
  const tailor = useTailorScript();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (scripts.data ?? []).filter(
      (s) =>
        s.category === category &&
        (!q || s.title.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)),
    );
  }, [scripts.data, category, query]);

  const selected = list.find((s) => s.id === selectedId) ?? list[0] ?? null;
  const tailorKey = `${selected?.id}-${appId}`;
  const tailored = tailoredFor?.key === tailorKey ? tailoredFor.text : null;
  const setTailored = (text: string) => setTailoredFor({ key: tailorKey, text });

  const values = useMemo(() => ({ ...ctx.data, ...manual }), [ctx.data, manual]);
  const keys = selected ? placeholders(selected.title + selected.body) : [];
  // placeholders the app can't fill: ask for them
  const missing = keys.filter((k) => !ctx.data?.[k]);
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

  const openApps = (apps.data ?? []).filter(
    (a) => a.status !== "rejected" && a.status !== "ghosted",
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Scripts"
        description="Ready-to-send replies, application answers and call notes. Placeholders fill in from your master resume, profile and the selected application."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus /> Script
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={category} onValueChange={(v) => setCategory(v as ScriptCategory)}>
          <TabsList>
            {CATEGORIES.map((c) => (
              <TabsTrigger key={c.id} value={c.id}>
                {c.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search scripts"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select
          value={appId ? String(appId) : NONE}
          onValueChange={(v) => setAppId(v === NONE ? null : Number(v))}
        >
          <SelectTrigger className="w-full sm:w-80">
            <SelectValue placeholder="For application…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>No application selected</SelectItem>
            {openApps.map((a) => (
              <SelectItem key={a.id} value={String(a.id)}>
                {a.company}: {a.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {scripts.isLoading ? (
        <Skeleton className="h-96" />
      ) : list.length === 0 ? (
        <EmptyState>No scripts here{query ? " match your search" : ""}.</EmptyState>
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
                    <Pencil /> Edit
                  </Button>
                  <CopyButton text={filled} />
                </div>
              </div>

              {missing.length > 0 && (
                <div className="grid gap-3 rounded-md bg-muted/50 p-3 sm:grid-cols-2">
                  {missing.map((k) => (
                    <div key={k} className="grid gap-1">
                      <Label htmlFor={`ph-${k}`} className="text-xs">
                        {humanize(k)}
                      </Label>
                      <Input
                        id={`ph-${k}`}
                        className="h-8"
                        value={manual[k] ?? ""}
                        placeholder={
                          k === "company" || k === "role" ? "or pick an application above" : ""
                        }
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

              <div className="grid gap-2 border-t pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="h-8 flex-1"
                    placeholder="Extra instructions for Claude (optional), e.g. under 100 words"
                    value={note}
                    maxLength={500}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!appId || tailor.isPending}
                    title={appId ? "" : "Pick an application first"}
                    onClick={() =>
                      tailor.mutate(
                        { id: selected.id, applicationId: appId!, note },
                        { onSuccess: (r) => setTailored(r.text) },
                      )
                    }
                  >
                    <Sparkles /> {tailor.isPending ? "Tailoring…" : "Tailor with Claude"}
                  </Button>
                </div>
                {tailored !== null && (
                  <>
                    <Textarea
                      rows={12}
                      value={tailored}
                      onChange={(e) => setTailored(e.target.value)}
                    />
                    <div className="flex justify-end">
                      <CopyButton text={tailored} label="Copy tailored" />
                    </div>
                  </>
                )}
              </div>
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
