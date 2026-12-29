import { CornerDownLeft } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import type { NoteKind } from "@/api/client";
import { useSaveNote } from "@/api/notes";
import { Pill } from "@/components/formbits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

import { KINDS, kindOf, paper } from "./kinds";

const PROMPTS: Record<NoteKind, string> = {
  idea: tr("What if…"),
  link: tr("What is this link about?"),
  remember: tr("What must not be forgotten?"),
  note: tr("What's on your mind?"),
};

/** Write a note in one go: pick the kind, type, press Enter. */
export function QuickCapture() {
  const save = useSaveNote();
  const [kind, setKind] = useState<NoteKind>("idea");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [day, setDay] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const k = kindOf(kind);

  // a pasted link alone is a link note, whatever kind is picked
  const onlyUrl = /^https?:\/\/\S+$/.test(text.trim());
  const link = onlyUrl ? text.trim() : kind === "link" ? url.trim() : "";
  const ready = text.trim() || link;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ready || save.isPending) return;
    const [first, ...rest] = onlyUrl ? [""] : text.trim().split("\n");
    save.mutate(
      {
        data: {
          kind: onlyUrl && kind !== "remember" ? "link" : kind,
          title: first.slice(0, 300) || null,
          body: rest.join("\n").trim() || null,
          url: link || null,
          remind_on: kind === "remember" && day ? day : null,
        },
      },
      {
        onSuccess: () => {
          setText("");
          setUrl("");
          setDay("");
          ref.current?.focus();
        },
      },
    );
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form
      onSubmit={submit}
      className="relative overflow-hidden rounded-3xl border p-4 shadow-soft transition-colors duration-500 md:p-5"
      style={{
        background: `linear-gradient(135deg, ${paper(k.color, 22)}, var(--card) 70%)`,
        borderColor: `color-mix(in oklab, var(--series-${k.color}) 35%, var(--border))`,
      }}
    >
      <k.icon
        aria-hidden
        className="pointer-events-none absolute -top-6 -right-6 size-36 rotate-12 opacity-[0.07] transition-all duration-500"
      />
      <div className="relative flex flex-wrap gap-2" role="group" aria-label={tr("Kind")}>
        {KINDS.map((x) => (
          <Pill
            key={x.kind}
            active={kind === x.kind}
            onClick={() => {
              setKind(x.kind);
              ref.current?.focus();
            }}
          >
            <x.icon className="size-3.5" /> {x.label}
          </Pill>
        ))}
      </div>
      <Textarea
        ref={ref}
        rows={2}
        value={text}
        aria-label={tr("New note")}
        placeholder={PROMPTS[kind]}
        onKeyDown={onKey}
        onChange={(e) => setText(e.target.value)}
        className="relative mt-3 min-h-16 resize-none border-0 bg-transparent px-0 text-base shadow-none focus-visible:ring-0 md:text-lg dark:bg-transparent"
      />
      <div className="relative mt-2 flex flex-wrap items-center gap-2">
        {kind === "link" && !onlyUrl && (
          <Input
            type="url"
            value={url}
            placeholder="https://"
            aria-label={tr("Link")}
            onKeyDown={onKey}
            onChange={(e) => setUrl(e.target.value)}
            className="h-8 max-w-xs flex-1 bg-background/60"
          />
        )}
        {kind === "remember" && (
          <Input
            type="date"
            value={day}
            aria-label={tr("By when")}
            onChange={(e) => setDay(e.target.value)}
            className="h-8 w-40 bg-background/60"
          />
        )}
        <span className="mr-auto hidden text-xs text-muted-foreground sm:inline">
          {tr("Enter saves, Shift+Enter is a new line. The first line becomes the title.")}
        </span>
        <Button type="submit" size="sm" disabled={!ready || save.isPending}>
          <CornerDownLeft /> {tr("Save")}
        </Button>
      </div>
    </form>
  );
}
