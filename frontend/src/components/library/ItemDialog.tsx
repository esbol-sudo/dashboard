import { ExternalLink, Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { LibraryItem, LibraryKind, LibraryStatus } from "@/api/client";
import { useDeleteLibraryItem, useSaveLibraryItem } from "@/api/library";
import { FormFooter, Pill } from "@/components/formbits";
import { Md } from "@/components/markdown";
import { Button } from "@/components/ui/button";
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
import { fmtDate, todayISO } from "@/lib/dates";
import { tr } from "@/lib/i18n";

import { Cover } from "./Cover";
import { KINDS, STATUSES, host, kindOf, statusLabel } from "./kinds";
import { Stars, StarsInput } from "./Stars";

export type Draft = { kind: LibraryKind; status?: LibraryStatus };

/** Reading view of an item: the review and what it gave. */
function View({ item, onEdit }: { item: LibraryItem; onEdit: () => void }) {
  const k = kindOf(item.kind);
  return (
    <div className="grid gap-5">
      <div className="flex gap-4">
        <Cover
          item={item}
          className={item.kind === "video" || item.kind === "link" ? "w-40" : "w-24"}
        />
        <DialogHeader className="min-w-0 flex-1 text-left">
          <DialogTitle className="text-xl leading-snug">{item.title}</DialogTitle>
          <DialogDescription className="flex flex-col gap-1.5">
            {item.creator && <span>{item.creator}</span>}
            <span className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1">
                <k.icon className="size-3.5" /> {k.label}
              </span>
              <span>·</span>
              <span>{statusLabel(item.status, item.kind)}</span>
              {item.finished_on && (
                <>
                  <span>·</span>
                  <span>{fmtDate(item.finished_on)}</span>
                </>
              )}
            </span>
            <Stars value={item.rating} />
          </DialogDescription>
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-1 text-sm text-[var(--series-blue)] hover:underline"
            >
              <ExternalLink className="size-3.5" /> {host(item.url)}
            </a>
          )}
        </DialogHeader>
      </div>
      {item.takeaways && (
        <section
          className="rounded-xl border-l-4 p-3"
          style={{
            borderColor: "var(--series-green)",
            background: "color-mix(in oklab, var(--series-green) 8%, var(--card))",
          }}
        >
          <h3 className="mb-1 text-sm font-semibold">{tr("What it gave me")}</h3>
          <Md text={item.takeaways} className="text-sm" />
        </section>
      )}
      {item.review && (
        <section>
          <h3 className="mb-1 text-sm font-semibold">{tr("My review")}</h3>
          <Md text={item.review} className="text-sm" />
        </section>
      )}
      {!item.review && !item.takeaways && (
        <p className="text-sm text-muted-foreground">
          {tr("No review yet. Write down what you thought of it and what was useful.")}
        </p>
      )}
      <div className="flex justify-end">
        <Button variant="outline" onClick={onEdit}>
          <Pencil /> {tr("Edit")}
        </Button>
      </div>
    </div>
  );
}

function Form({
  item,
  draft,
  onClose,
}: {
  item: LibraryItem | null;
  draft: Draft;
  onClose: () => void;
}) {
  const save = useSaveLibraryItem();
  const del = useDeleteLibraryItem();
  const [kind, setKind] = useState<LibraryKind>(item?.kind ?? draft.kind);
  const [status, setStatus] = useState<LibraryStatus>(item?.status ?? draft.status ?? "done");
  const [title, setTitle] = useState(item?.title ?? "");
  const [creator, setCreator] = useState(item?.creator ?? "");
  const [url, setUrl] = useState(item?.url ?? "");
  const [rating, setRating] = useState<number | null>(item?.rating ?? null);
  const [finished, setFinished] = useState(
    item ? (item.finished_on ?? "") : (draft.status ?? "done") === "done" ? todayISO() : "",
  );
  const [review, setReview] = useState(item?.review ?? "");
  const [takeaways, setTakeaways] = useState(item?.takeaways ?? "");
  const k = kindOf(kind);

  const pickStatus = (s: LibraryStatus) => {
    if (s === "done" && !finished) setFinished(todayISO());
    setStatus(s);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: item?.id,
        data: {
          kind,
          status,
          title,
          creator: creator || null,
          url: url.trim() || null,
          rating,
          review: review || null,
          takeaways: takeaways || null,
          finished_on: status === "done" && finished ? finished : null,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{item ? tr("Edit") : tr("Add to the library")}</DialogTitle>
        <DialogDescription className="sr-only">{k.label}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Kind")}>
        {KINDS.map((x) => (
          <Pill key={x.kind} active={kind === x.kind} onClick={() => setKind(x.kind)}>
            <x.icon className="size-3.5" /> {x.label}
          </Pill>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Status")}>
        {STATUSES.map((s) => (
          <Pill key={s} active={status === s} onClick={() => pickStatus(s)}>
            {statusLabel(s, kind)}
          </Pill>
        ))}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="l-title">{tr("Title")}</Label>
        <Input
          id="l-title"
          required
          autoFocus={!item}
          maxLength={300}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="l-creator">{k.creator}</Label>
          <Input
            id="l-creator"
            maxLength={200}
            value={creator}
            onChange={(e) => setCreator(e.target.value)}
          />
        </div>
        {status === "done" && (
          <div className="grid gap-2">
            <Label htmlFor="l-day">
              {kind === "book" ? tr("Finished reading") : tr("Watched on")}
            </Label>
            <Input
              id="l-day"
              type="date"
              value={finished}
              onChange={(e) => setFinished(e.target.value)}
            />
          </div>
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="l-url">{tr("Link")}</Label>
        <Input
          id="l-url"
          type="url"
          maxLength={2000}
          value={url}
          placeholder="https://"
          onChange={(e) => setUrl(e.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label>{tr("Rating")}</Label>
        <StarsInput value={rating} onChange={setRating} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="l-take">{tr("What it gave me")}</Label>
        <Textarea
          id="l-take"
          rows={4}
          value={takeaways}
          placeholder={tr("Ideas, quotes and what you will do differently. A list works well.")}
          onChange={(e) => setTakeaways(e.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="l-review">{tr("My review")}</Label>
        <Textarea
          id="l-review"
          rows={6}
          value={review}
          placeholder={tr("Markdown works: **bold**, lists, links")}
          onChange={(e) => setReview(e.target.value)}
        />
      </div>
      <FormFooter
        submit={tr("Save")}
        disabled={save.isPending || !title.trim()}
        onDelete={
          item
            ? () => {
                if (confirm(tr("Delete «{0}»?", item.title)))
                  del.mutate(item.id, { onSuccess: onClose });
              }
            : undefined
        }
      />
    </form>
  );
}

/** Opens on the reading view for an item, on the form for a new one. */
export function ItemDialog({
  item,
  draft,
  onClose,
}: {
  item: LibraryItem | null;
  draft: Draft;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(!item);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        {item && !editing ? (
          <View item={item} onEdit={() => setEditing(true)} />
        ) : (
          <Form item={item} draft={draft} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}
