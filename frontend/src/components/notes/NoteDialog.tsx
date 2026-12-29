import { useState, type FormEvent } from "react";

import type { Note, NoteKind } from "@/api/client";
import { useDeleteNote, useSaveNote } from "@/api/notes";
import { ColorPicker } from "@/components/common";
import { FormFooter, Pill } from "@/components/formbits";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

import { KINDS, kindOf } from "./kinds";

export function NoteDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const save = useSaveNote();
  const del = useDeleteNote();
  const [kind, setKind] = useState<NoteKind>(note.kind);
  const [color, setColor] = useState(note.color);
  const [title, setTitle] = useState(note.title ?? "");
  const [body, setBody] = useState(note.body ?? "");
  const [url, setUrl] = useState(note.url ?? "");
  const [remindOn, setRemindOn] = useState(note.remind_on ?? "");
  const [pinned, setPinned] = useState(note.pinned);
  const empty = !title.trim() && !body.trim() && !url.trim();

  const pickKind = (k: NoteKind) => {
    // keep a colour the user chose, follow the kind otherwise
    if (color === kindOf(kind).color) setColor(kindOf(k).color as Note["color"]);
    setKind(k);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: note.id,
        data: {
          kind,
          color,
          title: title || null,
          body: body || null,
          url: url.trim() || null,
          remind_on: kind === "remember" && remindOn ? remindOn : null,
          pinned,
          done: kind === "remember" && note.done,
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
            <DialogTitle>{tr("Edit note")}</DialogTitle>
            <DialogDescription className="sr-only">{kindOf(kind).label}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Kind")}>
            {KINDS.map((k) => (
              <Pill key={k.kind} active={kind === k.kind} onClick={() => pickKind(k.kind)}>
                <k.icon className="size-3.5" /> {k.label}
              </Pill>
            ))}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="n-title">{tr("Title")}</Label>
            <Input
              id="n-title"
              maxLength={300}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="n-body">{tr("Text")}</Label>
            <Textarea
              id="n-body"
              rows={6}
              value={body}
              placeholder={tr("Markdown works: **bold**, lists, links")}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="n-url">{tr("Link")}</Label>
            <Input
              id="n-url"
              type="url"
              maxLength={2000}
              value={url}
              placeholder="https://"
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          {kind === "remember" && (
            <div className="grid gap-2">
              <Label htmlFor="n-day">{tr("By when")}</Label>
              <Input
                id="n-day"
                type="date"
                value={remindOn}
                onChange={(e) => setRemindOn(e.target.value)}
              />
            </div>
          )}
          <div className="grid gap-2">
            <Label>{tr("Color")}</Label>
            <ColorPicker value={color} onChange={(c) => setColor(c as Note["color"])} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={pinned} onCheckedChange={setPinned} /> {tr("Pin to the top")}
          </label>
          <FormFooter
            submit={tr("Save")}
            disabled={save.isPending || empty}
            onDelete={() => {
              if (confirm(tr("Delete this note?"))) del.mutate(note.id, { onSuccess: onClose });
            }}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
