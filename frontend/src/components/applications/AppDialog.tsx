import { ExternalLink, FileText } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { ApplicationDetail } from "@/api/client";
import { useApplication, useDeleteApplication, useUpdateApplication } from "@/api/applications";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

import { STATUS_LABEL } from "./status";

function Form({ app, onClose }: { app: ApplicationDetail; onClose: () => void }) {
  const update = useUpdateApplication();
  const del = useDeleteApplication();
  const [f, setF] = useState({
    next_action: app.next_action ?? "",
    next_action_at: app.next_action_at ?? "",
    applied_at: app.applied_at ?? "",
    contact_name: app.contact_name ?? "",
    contact_email: app.contact_email ?? "",
    contact_url: app.contact_url ?? "",
    salary_expectation: app.salary_expectation ? String(app.salary_expectation) : "",
    notes: app.notes ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((s) => ({ ...s, [k]: e.target.value }));
  const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate(
      {
        id: app.id,
        patch: {
          next_action: orNull(f.next_action),
          next_action_at: orNull(f.next_action_at),
          applied_at: orNull(f.applied_at),
          contact_name: orNull(f.contact_name),
          contact_email: orNull(f.contact_email),
          contact_url: orNull(f.contact_url),
          salary_expectation: f.salary_expectation ? Number(f.salary_expectation) : null,
          notes: orNull(f.notes),
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle className="pr-6">
          {app.company}: {app.title}
        </DialogTitle>
        <DialogDescription>
          {STATUS_LABEL[app.status]}
          {app.location ? ` · ${app.location}` : ""} · source: {app.source}
        </DialogDescription>
        <div className="flex flex-wrap gap-2 pt-1">
          {app.url && (
            <Button asChild size="sm" variant="outline">
              <a href={app.url} target="_blank" rel="noreferrer">
                Job posting <ExternalLink />
              </a>
            </Button>
          )}
          {app.resume_doc_url && (
            <Button asChild size="sm" variant="outline">
              <a href={app.resume_doc_url} target="_blank" rel="noreferrer">
                <FileText /> Resume
              </a>
            </Button>
          )}
        </div>
      </DialogHeader>

      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <div className="grid gap-1.5">
          <Label htmlFor="a-next">Next step</Label>
          <Input
            id="a-next"
            value={f.next_action}
            placeholder="Message the recruiter"
            onChange={set("next_action")}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-next-at">When</Label>
          <Input
            id="a-next-at"
            type="date"
            value={f.next_action_at}
            onChange={set("next_action_at")}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="a-contact">Contact</Label>
          <Input id="a-contact" value={f.contact_name} onChange={set("contact_name")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-email">Email</Label>
          <Input
            id="a-email"
            type="email"
            value={f.contact_email}
            onChange={set("contact_email")}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-url">LinkedIn</Label>
          <Input id="a-url" value={f.contact_url} onChange={set("contact_url")} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="a-applied">Applied on</Label>
          <Input id="a-applied" type="date" value={f.applied_at} onChange={set("applied_at")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-salary">Salary expectation, $/yr</Label>
          <Input
            id="a-salary"
            type="number"
            inputMode="numeric"
            value={f.salary_expectation}
            onChange={set("salary_expectation")}
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="a-notes">Notes</Label>
        <Textarea id="a-notes" rows={3} value={f.notes} onChange={set("notes")} />
      </div>

      <section>
        <h3 className="mb-2 text-sm font-medium">History</h3>
        <ol className="grid gap-1 border-l pl-4 text-sm">
          {app.events.map((e, i) => (
            <li key={i} className="relative">
              <span className="absolute top-2 -left-[1.3rem] size-2 rounded-full bg-muted-foreground" />
              <span className="text-muted-foreground tabular-nums">
                {new Date(e.at).toLocaleDateString("ru-RU")}
              </span>{" "}
              {e.from_status
                ? `${STATUS_LABEL[e.from_status as keyof typeof STATUS_LABEL] ?? e.from_status} → `
                : ""}
              {STATUS_LABEL[e.to_status as keyof typeof STATUS_LABEL] ?? e.to_status}
              {e.note && <span className="text-muted-foreground"> · {e.note}</span>}
            </li>
          ))}
        </ol>
      </section>

      <DialogFooter className="gap-2 sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          className="text-destructive"
          onClick={() =>
            confirm("Remove this application from the tracker?") &&
            del.mutate(app.id, { onSuccess: onClose })
          }
        >
          Delete
        </Button>
        <Button type="submit" disabled={update.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AppDialog({ id, onClose }: { id: number | null; onClose: () => void }) {
  const q = useApplication(id);
  return (
    <Dialog open={id !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        {q.data ? (
          <Form key={q.data.id} app={q.data} onClose={onClose} />
        ) : (
          <Skeleton className="h-80" />
        )}
      </DialogContent>
    </Dialog>
  );
}
