import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError, api, unwrap, type SourceIn } from "./client";

const pk = {
  all: ["projects"] as const,
  list: ["projects", "list"] as const,
  one: (id: number) => ["projects", "one", id] as const,
  ms: ["microsoft", "status"] as const,
  convs: ["microsoft", "conversations"] as const,
};

/** Full-page redirect: Microsoft sign-in must run in the top-level window. */
export const msConnectUrl = (channels: boolean) =>
  `/api/microsoft/connect${channels ? "?channels=true" : ""}`;

export function useProjects() {
  return useQuery({ queryKey: pk.list, queryFn: async () => unwrap(await api.GET("/projects")) });
}

export function useProject(id: number | null) {
  return useQuery({
    queryKey: pk.one(id ?? 0),
    enabled: id !== null,
    queryFn: async () =>
      unwrap(await api.GET("/projects/{project_id}", { params: { path: { project_id: id! } } })),
  });
}

export function useSaveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: number | null;
      body: { name: string; description: string | null };
    }) =>
      id === null
        ? unwrap(await api.POST("/projects", { body }))
        : unwrap(
            await api.PATCH("/projects/{project_id}", {
              params: { path: { project_id: id } },
              body,
            }),
          ),
    onSuccess: () => qc.invalidateQueries({ queryKey: pk.all }),
  });
}

export function useDeleteProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/projects/{project_id}", { params: { path: { project_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: pk.all }),
  });
}

export function useAddSource(projectId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: SourceIn) =>
      unwrap(
        await api.POST("/projects/{project_id}/sources", {
          params: { path: { project_id: projectId } },
          body,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: pk.all }),
  });
}

export function useDeleteSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(
        await api.DELETE("/projects/sources/{source_id}", { params: { path: { source_id: id } } }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: pk.all }),
  });
}

/** Raw upload of the WhatsApp "Export chat" file (.txt or .zip). */
export function useUploadWhatsApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sourceId, file }: { sourceId: number; file: File }) => {
      const res = await fetch(`/api/projects/sources/${sourceId}/whatsapp`, {
        method: "POST",
        body: file,
        credentials: "same-origin",
        headers: { "Content-Type": "application/octet-stream" },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new ApiError(res.status, data?.detail ?? `Upload failed (${res.status})`);
      }
      return data as { total: number; new: number };
    },
    onSuccess: (r) => {
      toast.success(`Imported: ${r.new} new of ${r.total} messages`);
      return qc.invalidateQueries({ queryKey: pk.all });
    },
  });
}

export function useRunDigest(projectId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (days: number | null) =>
      unwrap(
        await api.POST("/projects/{project_id}/digest", {
          params: { path: { project_id: projectId }, query: days ? { days } : {} },
        }),
      ),
    onSuccess: (d) => {
      if (d.error) toast.error(d.error);
      else if (!d.message_count) toast("No new messages since the last digest");
      return qc.invalidateQueries({ queryKey: pk.all });
    },
  });
}

export function useDeleteDigest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(
        await api.DELETE("/projects/digests/{digest_id}", {
          params: { path: { digest_id: id } },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: pk.all }),
  });
}

export function useMicrosoftStatus() {
  return useQuery({
    queryKey: pk.ms,
    queryFn: async () => unwrap(await api.GET("/microsoft/status")),
  });
}

export function useConversations(enabled: boolean) {
  return useQuery({
    queryKey: pk.convs,
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => unwrap(await api.GET("/microsoft/conversations")),
  });
}

export function useDisconnectMicrosoft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/microsoft/disconnect")),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["microsoft"] }),
  });
}
