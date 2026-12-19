import { Plus, Search } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { Hadith } from "@/api/client";
import { useDeleteIslamItem, useHadiths, useSaveHadith } from "@/api/islam";
import { EmptyState } from "@/components/common";
import { FormFooter, Pill } from "@/components/formbits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

export function HadithTab() {
  const hadiths = useHadiths();
  const [editing, setEditing] = useState<Hadith | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);

  const list = hadiths.data ?? [];
  const topics = [...new Set(list.flatMap((h) => h.topic ?? []))].sort();
  const active = topic && topics.includes(topic) ? topic : null;
  const q = query.trim().toLowerCase();
  const shown = list.filter(
    (h) =>
      (!active || h.topic === active) &&
      (!q || [h.text, h.source, h.note, h.topic].some((x) => x?.toLowerCase().includes(q))),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={tr("Search hadiths")}
            placeholder={tr("Search")}
            className="pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button className="ml-auto" onClick={() => setEditing("new")}>
          <Plus /> {tr("Hadith")}
        </Button>
      </div>
      {topics.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <Pill active={!active} onClick={() => setTopic(null)}>
            {tr("All topics")}
          </Pill>
          {topics.map((t) => (
            <Pill key={t} active={active === t} onClick={() => setTopic(active === t ? null : t)}>
              {t}
            </Pill>
          ))}
        </div>
      )}
      {hadiths.data && !shown.length && (
        <EmptyState>
          {list.length
            ? tr("Nothing matches.")
            : tr("Save hadiths with their source and your notes.")}
        </EmptyState>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {shown.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => setEditing(h)}
            className="flex flex-col gap-2 rounded-2xl border bg-card p-4 text-left text-sm transition-colors hover:bg-muted/50"
          >
            <span dir="auto" className="line-clamp-8 whitespace-pre-wrap">
              {h.text}
            </span>
            {h.note && (
              <span className="line-clamp-4 border-l-2 pl-3 whitespace-pre-wrap text-muted-foreground">
                {h.note}
              </span>
            )}
            <span className="mt-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {h.source}
              {h.topic && <Badge variant="outline">{h.topic}</Badge>}
              {h.learned && <Badge className="ml-auto">{tr("Learned")}</Badge>}
            </span>
          </button>
        ))}
      </div>
      {editing && (
        <HadithDialog
          hadith={editing === "new" ? undefined : editing}
          topics={topics}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function HadithDialog({
  hadith,
  topics,
  onClose,
}: {
  hadith?: Hadith;
  topics: string[];
  onClose: () => void;
}) {
  const save = useSaveHadith();
  const del = useDeleteIslamItem();
  const [text, setText] = useState(hadith?.text ?? "");
  const [source, setSource] = useState(hadith?.source ?? "");
  const [topic, setTopic] = useState(hadith?.topic ?? "");
  const [note, setNote] = useState(hadith?.note ?? "");
  const [learned, setLearned] = useState(hadith?.learned ?? false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: hadith?.id,
        data: {
          text: text.trim(),
          source: source || null,
          topic: topic || null,
          note: note || null,
          learned,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{hadith ? tr("Edit hadith") : tr("New hadith")}</DialogTitle>
            <DialogDescription>
              {tr("Text, where it's from and what you took from it.")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="hd-text">{tr("Text")}</Label>
            <Textarea
              id="hd-text"
              dir="auto"
              required
              autoFocus={!hadith}
              rows={5}
              maxLength={20000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="hd-source">{tr("Source")}</Label>
              <Input
                id="hd-source"
                maxLength={200}
                value={source}
                placeholder={tr("Sahih al-Bukhari, no.")}
                onChange={(e) => setSource(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="hd-topic">{tr("Topic")}</Label>
              <Input
                id="hd-topic"
                list="hadith-topics"
                maxLength={60}
                value={topic}
                placeholder={tr("Patience")}
                onChange={(e) => setTopic(e.target.value)}
              />
              <datalist id="hadith-topics">
                {topics.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="hd-note">{tr("My note")}</Label>
            <Textarea
              id="hd-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <Label className="w-fit">
            <Checkbox checked={learned} onCheckedChange={(v) => setLearned(v === true)} />
            {tr("Learned by heart")}
          </Label>
          <FormFooter
            submit={hadith ? tr("Save") : tr("Add")}
            disabled={save.isPending || !text.trim()}
            onDelete={
              hadith &&
              (() => {
                if (confirm(tr("Delete this hadith?")))
                  del.mutate({ what: "hadith", id: hadith.id }, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
