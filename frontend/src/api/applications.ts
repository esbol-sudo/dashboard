import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, unwrap, type Application, type ApplicationIn, type ApplicationPatch } from "./client";
import { tr } from "@/lib/i18n";

const ak = { list: ["applications", "list"] as const };
const interviewsList = ["interviews", "list"] as const;

export function useApplications() {
  return useQuery({
    queryKey: ak.list,
    queryFn: async () => unwrap(await api.GET("/applications")),
  });
}

function usePut() {
  const qc = useQueryClient();
  return (a: Application) => {
    qc.setQueryData<Application[]>(ak.list, (old) =>
      old?.some((x) => x.id === a.id)
        ? old.map((x) => (x.id === a.id ? a : x))
        : [a, ...(old ?? [])],
    );
    // a status change can create an interview card
    if (a.interview_id) qc.invalidateQueries({ queryKey: interviewsList });
  };
}

export function useImportApplications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (csv: string) =>
      unwrap(await api.POST("/applications/import", { body: { csv } })),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ak.list });
      if (r.interviews.length) qc.invalidateQueries({ queryKey: interviewsList });
      const parts = [
        tr("{0} new", r.created),
        tr("{0} updated", r.updated),
        tr("{0} unchanged", r.unchanged),
      ];
      if (r.interviews.length) parts.push(tr("{0} interview card(s) created", r.interviews.length));
      toast.success(tr("Imported {0} rows: {1}", r.total, parts.join(", ")));
      for (const e of r.errors.slice(0, 3)) toast.warning(e);
    },
  });
}

export function useCreateApplication() {
  const put = usePut();
  return useMutation({
    mutationFn: async (body: ApplicationIn) => unwrap(await api.POST("/applications", { body })),
    onSuccess: put,
  });
}

export function useUpdateApplication() {
  const put = usePut();
  return useMutation({
    mutationFn: async ({ id, body }: { id: number; body: ApplicationPatch }) =>
      unwrap(await api.PATCH("/applications/{aid}", { params: { path: { aid: id } }, body })),
    onSuccess: put,
  });
}

export function useStartInterview() {
  const put = usePut();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.POST("/applications/{aid}/interview", { params: { path: { aid: id } } })),
    onSuccess: put,
  });
}

export function useDeleteApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/applications/{aid}", { params: { path: { aid: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ak.list }),
  });
}
