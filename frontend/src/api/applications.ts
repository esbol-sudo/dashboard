import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { todayISO } from "@/lib/dates";

import { api, unwrap, type AppPatch, type AppStatus, type Application } from "./client";

export const ak = {
  list: ["apps", "list"] as const,
  one: (id: number) => ["apps", "one", id] as const,
  stats: ["apps", "stats"] as const,
  reminders: ["apps", "reminders"] as const,
};

const invalidateAll = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ["apps"] }),
    // tracked jobs leave the digest / matched lists
    qc.invalidateQueries({ queryKey: ["jobs"] }),
  ]);

export function useApplications() {
  return useQuery({
    queryKey: ak.list,
    queryFn: async () => unwrap(await api.GET("/applications")),
  });
}

export function useApplication(id: number | null) {
  return useQuery({
    queryKey: ak.one(id ?? 0),
    enabled: id !== null,
    queryFn: async () =>
      unwrap(await api.GET("/applications/{app_id}", { params: { path: { app_id: id! } } })),
  });
}

export function useAppStats() {
  return useQuery({
    queryKey: ak.stats,
    queryFn: async () =>
      unwrap(await api.GET("/applications/stats", { params: { query: { today: todayISO() } } })),
  });
}

export function useReminders() {
  return useQuery({
    queryKey: ak.reminders,
    queryFn: async () =>
      unwrap(
        await api.GET("/applications/reminders", { params: { query: { today: todayISO() } } }),
      ),
  });
}

export function useCreateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      body:
        | { job_id: number; status?: "saved" | "applied" }
        | {
            company: string;
            title: string;
            url?: string | null;
            location?: string | null;
            status?: "saved" | "applied";
          },
    ) => unwrap(await api.POST("/applications", { body })),
    onSuccess: () => {
      toast.success("Added to the tracker");
      return invalidateAll(qc);
    },
  });
}

export function useUpdateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: number; patch: AppPatch }) =>
      unwrap(
        await api.PATCH("/applications/{app_id}", {
          params: { path: { app_id: id } },
          body: patch,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["apps"] }),
  });
}

export function useDeleteApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/applications/{app_id}", { params: { path: { app_id: id } } })),
    onSuccess: () => invalidateAll(qc),
  });
}

type MoveArgs = {
  id: number;
  status: AppStatus;
  afterId: number | null;
  beforeId: number | null;
  optimistic: Application[];
};

/** Drag-n-drop move: optimistic list update, rollback on error. */
export function useMoveApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: MoveArgs) =>
      unwrap(
        await api.POST("/applications/{app_id}/move", {
          params: { path: { app_id: a.id } },
          body: { status: a.status, after_id: a.afterId, before_id: a.beforeId },
        }),
      ),
    onMutate: async (a) => {
      await qc.cancelQueries({ queryKey: ak.list });
      const previous = qc.getQueryData<Application[]>(ak.list);
      qc.setQueryData(ak.list, a.optimistic);
      return { previous };
    },
    onError: (_e, _a, ctx) => {
      if (ctx?.previous) qc.setQueryData(ak.list, ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["apps"] }),
  });
}
