import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, unwrap, type ScriptIn } from "./client";

const sk = {
  list: ["scripts", "list"] as const,
  ctx: (appId: number | null) => ["scripts", "ctx", appId] as const,
};

export function useScripts() {
  return useQuery({ queryKey: sk.list, queryFn: async () => unwrap(await api.GET("/scripts")) });
}

/** Placeholder values from the master resume, profile and (optionally) an application. */
export function useScriptContext(applicationId: number | null) {
  return useQuery({
    queryKey: sk.ctx(applicationId),
    queryFn: async () =>
      unwrap(
        await api.GET("/scripts/context", {
          params: { query: applicationId ? { application_id: applicationId } : {} },
        }),
      ),
  });
}

export function useSaveScript() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: number | null; body: ScriptIn }) =>
      id === null
        ? unwrap(await api.POST("/scripts", { body }))
        : unwrap(
            await api.PATCH("/scripts/{script_id}", { params: { path: { script_id: id } }, body }),
          ),
    onSuccess: () => {
      toast.success("Script saved");
      return qc.invalidateQueries({ queryKey: sk.list });
    },
  });
}

export function useDeleteScript() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/scripts/{script_id}", { params: { path: { script_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: sk.list }),
  });
}

export function useTailorScript() {
  return useMutation({
    mutationFn: async ({
      id,
      applicationId,
      note,
    }: {
      id: number;
      applicationId: number;
      note?: string;
    }) =>
      unwrap(
        await api.POST("/scripts/{script_id}/tailor", {
          params: { path: { script_id: id } },
          body: { application_id: applicationId, note: note || null },
        }),
      ),
  });
}
