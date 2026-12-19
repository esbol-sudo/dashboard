import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, unwrap, type ScriptIn } from "./client";
import { tr } from "@/lib/i18n";

const sk = {
  list: ["scripts", "list"] as const,
};

export function useScripts() {
  return useQuery({ queryKey: sk.list, queryFn: async () => unwrap(await api.GET("/scripts")) });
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
      toast.success(tr("Script saved"));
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
