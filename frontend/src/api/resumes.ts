import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, unwrap, type MasterResume } from "./client";

const IN_PROGRESS = new Set(["queued", "tailoring", "uploading"]);
export const isBusy = (status: string | undefined) => !!status && IN_PROGRESS.has(status);

export const rk = {
  master: ["resumes", "master"] as const,
  list: ["resumes", "list"] as const,
  one: (id: number) => ["resumes", "one", id] as const,
  config: ["resumes", "config"] as const,
  google: ["google", "status"] as const,
};

export function useResumeConfig() {
  return useQuery({
    queryKey: rk.config,
    queryFn: async () => unwrap(await api.GET("/resumes/config")),
  });
}

export function useMaster() {
  return useQuery({
    queryKey: rk.master,
    queryFn: async () => unwrap(await api.GET("/resumes/master")),
  });
}

export function useSaveMaster() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: MasterResume) => unwrap(await api.PUT("/resumes/master", { body })),
    onSuccess: (data) => {
      qc.setQueryData(rk.master, data);
      toast.success("Мастер-резюме сохранено");
    },
  });
}

/** All generated resumes; polls while any is still being generated. */
export function useResumes() {
  return useQuery({
    queryKey: rk.list,
    queryFn: async () => unwrap(await api.GET("/resumes")),
    refetchInterval: (q) => (q.state.data?.some((r) => isBusy(r.status)) ? 2500 : false),
  });
}

export function useResume(id: number | null) {
  return useQuery({
    queryKey: rk.one(id ?? 0),
    enabled: id !== null,
    queryFn: async () =>
      unwrap(await api.GET("/resumes/{resume_id}", { params: { path: { resume_id: id! } } })),
    refetchInterval: (q) => (isBusy(q.state.data?.status) ? 2500 : false),
  });
}

export function useGenerateResume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (jobId: number) =>
      unwrap(await api.POST("/resumes/generate", { body: { job_id: jobId } })),
    onSuccess: () => {
      toast.success("Генерация резюме запущена, обычно это 30–60 секунд");
      return qc.invalidateQueries({ queryKey: rk.list });
    },
  });
}

export function useRetryResume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.POST("/resumes/{resume_id}/retry", { params: { path: { resume_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["resumes"] }),
  });
}

export function useDeleteResume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/resumes/{resume_id}", { params: { path: { resume_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["resumes"] }),
  });
}

export function useGoogleStatus() {
  return useQuery({
    queryKey: rk.google,
    queryFn: async () => unwrap(await api.GET("/google/status")),
  });
}

export function useDisconnectGoogle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/google/disconnect")),
    onSuccess: () => qc.invalidateQueries({ queryKey: rk.google }),
  });
}

/** Full-page redirect: Google consent must run in the top-level window. */
export const GOOGLE_CONNECT_URL = "/api/google/connect";
