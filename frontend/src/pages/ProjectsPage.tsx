import { formatDistanceToNow, parseISO } from "date-fns";
import {
  AlertCircle,
  ChevronDown,
  FolderKanban,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { useRef, useState } from "react";

import type { ProjectDigest, ProjectSource } from "@/api/client";
import {
  msConnectUrl,
  useAddSource,
  useConversations,
  useDeleteDigest,
  useDeleteProject,
  useDeleteSource,
  useDisconnectMicrosoft,
  useMicrosoftStatus,
  useProject,
  useProjects,
  useRunDigest,
  useSaveProject,
  useUploadWhatsApp,
} from "@/api/projects";
import { EmptyState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

const ago = (s: string) => formatDistanceToNow(parseISO(s), { addSuffix: true });
const when = (s: string) =>
  parseISO(s).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const KIND_LABEL: Record<ProjectSource["kind"], string> = {
  whatsapp: "WhatsApp",
  teams_chat: "Teams chat",
  teams_channel: "Teams channel",
};

// ------------------------------------------------------------------ dialogs

function ProjectDialog({
  project,
  open,
  onOpenChange,
  onSaved,
}: {
  project: { id: number; name: string; description: string | null } | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: (id: number) => void;
}) {
  const save = useSaveProject();
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(
              { id: project?.id ?? null, body: { name, description: description || null } },
              {
                onSuccess: (p) => {
                  onSaved(p.id);
                  onOpenChange(false);
                },
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
            <DialogDescription>
              A project groups the chats about one thing: a client, a team, a launch.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="p-name">Name</Label>
            <Input
              id="p-name"
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="p-desc">Context for the summary (optional)</Label>
            <Textarea
              id="p-desc"
              rows={3}
              maxLength={2000}
              placeholder="e.g. Migration of the billing service to EKS; I'm the DevOps lead."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SourceDialog({
  projectId,
  open,
  onOpenChange,
}: {
  projectId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const ms = useMicrosoftStatus();
  const [kind, setKind] = useState<"whatsapp" | "teams">("whatsapp");
  const [name, setName] = useState("");
  const [conv, setConv] = useState("");
  const convs = useConversations(open && kind === "teams" && !!ms.data?.connected);
  const add = useAddSource(projectId);
  const picked = convs.data?.find((c) => c.id === conv);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const body =
              kind === "whatsapp"
                ? { kind: "whatsapp" as const, name, external_id: null }
                : {
                    kind:
                      picked?.type === "channel"
                        ? ("teams_channel" as const)
                        : ("teams_chat" as const),
                    name: picked?.name ?? "Teams",
                    external_id: conv,
                  };
            add.mutate(body, { onSuccess: () => onOpenChange(false) });
          }}
        >
          <DialogHeader>
            <DialogTitle>Add a chat</DialogTitle>
            <DialogDescription>Messages from it go into this project's digest.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button
              type="button"
              variant={kind === "whatsapp" ? "default" : "outline"}
              onClick={() => setKind("whatsapp")}
            >
              <MessageCircle /> WhatsApp group
            </Button>
            <Button
              type="button"
              variant={kind === "teams" ? "default" : "outline"}
              onClick={() => setKind("teams")}
            >
              <Users /> Microsoft Teams
            </Button>
          </div>

          {kind === "whatsapp" ? (
            <div className="grid gap-2">
              <Label htmlFor="s-name">Group name</Label>
              <Input
                id="s-name"
                required
                maxLength={300}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Then upload the chat: in the group tap the name → Export chat → Without media, and
                upload the file here.
              </p>
            </div>
          ) : !ms.data?.configured ? (
            <p className="text-sm text-muted-foreground">
              Teams isn't set up on the server yet: MS_CLIENT_ID and MS_CLIENT_SECRET are missing in
              .env.
            </p>
          ) : !ms.data.connected ? (
            <Button asChild variant="outline">
              <a href={msConnectUrl(false)}>Sign in with your work Microsoft account</a>
            </Button>
          ) : convs.isPending ? (
            <Skeleton className="h-9" />
          ) : convs.isError ? (
            <p className="text-sm text-destructive">{convs.error.message}</p>
          ) : (
            <div className="grid gap-2">
              <Label>Chat or channel</Label>
              <Select value={conv} onValueChange={setConv}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pick a Teams chat" />
                </SelectTrigger>
                <SelectContent>
                  {convs.data?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.type === "channel" ? "# " : ""}
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!ms.data.channels && (
                <p className="text-xs text-muted-foreground">
                  Only chats are listed. For team channels,{" "}
                  <a className="underline" href={msConnectUrl(true)}>
                    grant channel access
                  </a>{" "}
                  (your IT admin may have to approve it).
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="submit"
              disabled={
                add.isPending || (kind === "teams" && !conv) || (kind === "whatsapp" && !name)
              }
            >
              Add
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ pieces

function SourceRow({ source }: { source: ProjectSource }) {
  const upload = useUploadWhatsApp();
  const del = useDeleteSource();
  const file = useRef<HTMLInputElement>(null);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      {source.kind === "whatsapp" ? (
        <MessageCircle className="size-4 text-emerald-600" />
      ) : (
        <Users className="size-4 text-indigo-500" />
      )}
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{source.name}</span>
        <span className="text-xs text-muted-foreground">
          {KIND_LABEL[source.kind]} · {source.messages} msgs
          {source.last_synced_at && ` · updated ${ago(source.last_synced_at)}`}
        </span>
      </span>
      {source.kind === "whatsapp" && (
        <>
          <input
            ref={file}
            type="file"
            accept=".txt,.zip,text/plain,application/zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload.mutate({ sourceId: source.id, file: f });
              e.target.value = "";
            }}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={upload.isPending}
            onClick={() => file.current?.click()}
          >
            <Upload /> {upload.isPending ? "Importing…" : "Upload export"}
          </Button>
        </>
      )}
      <Button
        size="icon"
        variant="ghost"
        className="size-8"
        aria-label={`Remove ${source.name}`}
        onClick={() =>
          confirm(`Remove “${source.name}” and its messages?`) && del.mutate(source.id)
        }
      >
        <Trash2 />
      </Button>
      {source.last_error && (
        <p className="flex w-full items-center gap-1 text-xs text-destructive">
          <AlertCircle className="size-3" /> {source.last_error}
        </p>
      )}
    </li>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-1">
      <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h4>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

type Summary = {
  headline: string;
  summary: string[];
  decisions: string[];
  action_items: { owner: string; task: string; due: string }[];
  open_questions: string[];
  for_me: string[];
};

function DigestView({ digest, compact }: { digest: ProjectDigest; compact?: boolean }) {
  const del = useDeleteDigest();
  const s = digest.summary as Summary | null;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{when(digest.created_at)}</span>
        <span>· {digest.message_count} messages</span>
        {!compact && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-7 text-xs"
            onClick={() => del.mutate(digest.id)}
          >
            Delete
          </Button>
        )}
      </div>
      {digest.error ? (
        <p className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4" /> {digest.error}
        </p>
      ) : !s ? (
        <p className="text-sm text-muted-foreground">No new messages in this period.</p>
      ) : (
        <>
          <p className="text-base font-medium">{s.headline}</p>
          {s.for_me.length > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
              <Section title="Needs you" items={s.for_me} />
            </div>
          )}
          <Section title="What happened" items={s.summary} />
          <Section title="Decisions" items={s.decisions} />
          {s.action_items.length > 0 && (
            <div className="grid gap-1">
              <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Action items
              </h4>
              <ul className="divide-y rounded-md border text-sm">
                {s.action_items.map((a, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <Badge variant="outline">{a.owner}</Badge>
                    <span className="min-w-0 flex-1">{a.task}</span>
                    {a.due && <span className="text-xs text-muted-foreground">{a.due}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Section title="Open questions" items={s.open_questions} />
        </>
      )}
    </div>
  );
}

function ProjectView({ id, onDeleted }: { id: number; onDeleted: () => void }) {
  const project = useProject(id);
  const run = useRunDigest(id);
  const del = useDeleteProject();
  const [editOpen, setEditOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  if (project.isPending) return <Skeleton className="h-96" />;
  if (!project.data) return null;
  const p = project.data;
  const digests = p.digests ?? [];
  const sources = p.sources ?? [];
  const latest = digests[0];
  const older = digests.slice(1);

  return (
    <div className="grid content-start gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">{p.name}</h2>
          {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil /> Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            onClick={() =>
              confirm(`Delete “${p.name}” with all its messages and digests?`) &&
              del.mutate(p.id, { onSuccess: onDeleted })
            }
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Chats</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setSourceOpen(true)}>
            <Plus /> Add chat
          </Button>
        </CardHeader>
        <CardContent>
          {sources.length ? (
            <ul className="divide-y">
              {sources.map((s) => (
                <SourceRow key={s.id} source={s} />
              ))}
            </ul>
          ) : (
            <EmptyState>Add a WhatsApp group or a Teams chat.</EmptyState>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Digest</CardTitle>
          <div className="flex">
            <Button
              size="sm"
              className="rounded-r-none"
              disabled={run.isPending || !sources.length}
              onClick={() => run.mutate(null)}
            >
              <RefreshCw className={cn(run.isPending && "animate-spin")} />
              {run.isPending ? "Summarizing…" : "Summarize new"}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  className="rounded-l-none border-l border-primary-foreground/20 px-2"
                  disabled={run.isPending || !sources.length}
                  aria-label="Summarize a period"
                >
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {[1, 3, 7].map((d) => (
                  <DropdownMenuItem key={d} onClick={() => run.mutate(d)}>
                    Last {d === 1 ? "24 hours" : `${d} days`}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4">
          {latest ? (
            <DigestView digest={latest} />
          ) : (
            <EmptyState>
              No digest yet. One is written every day at 4:00 AM; or press “Summarize new”.
            </EmptyState>
          )}
          {older.length > 0 && (
            <div className="border-t pt-3">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setHistoryOpen((v) => !v)}
                className="-ml-2"
              >
                <ChevronDown className={cn("transition-transform", historyOpen && "rotate-180")} />
                Earlier digests ({older.length})
              </Button>
              {historyOpen && (
                <div className="mt-3 grid gap-6">
                  {older.map((d) => (
                    <div key={d.id} className="border-l-2 pl-4">
                      <DigestView digest={d} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <ProjectDialog
        key={`edit-${p.id}-${editOpen}`}
        project={p}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSaved={() => {}}
      />
      <SourceDialog
        key={`src-${p.id}-${sourceOpen}`}
        projectId={p.id}
        open={sourceOpen}
        onOpenChange={setSourceOpen}
      />
    </div>
  );
}

function MicrosoftBadge() {
  const ms = useMicrosoftStatus();
  const disconnect = useDisconnectMicrosoft();
  if (!ms.data?.configured) return null;
  return ms.data.connected ? (
    <Button
      variant="outline"
      title="Disconnect Microsoft"
      onClick={() => confirm("Disconnect your Microsoft account?") && disconnect.mutate()}
    >
      <Users /> Teams: {ms.data.email}
    </Button>
  ) : (
    <Button asChild variant="outline">
      <a href={msConnectUrl(false)}>
        <Users /> Connect Teams
      </a>
    </Button>
  );
}

// ------------------------------------------------------------------ page

export function ProjectsPage() {
  const projects = useProjects();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const list = projects.data ?? [];
  const selected = list.find((p) => p.id === selectedId) ?? list[0] ?? null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Projects"
        description="Morning digests of your WhatsApp groups and Teams chats, written at 4:00 AM Austin time."
        actions={
          <div className="flex flex-wrap gap-2">
            <MicrosoftBadge />
            <Button onClick={() => setNewOpen(true)}>
              <Plus /> Project
            </Button>
          </div>
        }
      />

      {projects.isPending ? (
        <Skeleton className="h-96" />
      ) : !list.length ? (
        <EmptyState>
          <FolderKanban className="mx-auto mb-2 size-6" />
          No projects yet. Create one and add the chats it should follow.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(220px,300px)_1fr]">
          <ul className="grid content-start gap-1">
            {list.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={cn(
                    "grid w-full gap-0.5 rounded-md px-3 py-2 text-left hover:bg-accent",
                    selected?.id === p.id && "bg-accent",
                  )}
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">
                    {p.latest?.error
                      ? "Last digest failed"
                      : ((p.latest?.summary as Summary | null)?.headline ??
                        (p.latest ? "No new messages" : `${(p.sources ?? []).length} chats`))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && (
            <ProjectView key={selected.id} id={selected.id} onDeleted={() => setSelectedId(null)} />
          )}
        </div>
      )}

      <ProjectDialog
        key={`new-${newOpen}`}
        project={null}
        open={newOpen}
        onOpenChange={setNewOpen}
        onSaved={setSelectedId}
      />
    </div>
  );
}
