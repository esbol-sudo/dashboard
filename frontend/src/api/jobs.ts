import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, unwrap, type JobProfilePatch, type JobStatus } from "./client";

type View = "matched" | "saved" | "hidden" | "applied" | "rejected";

const all = ["jobs"] as const;
export const jk = {
  digest: ["jobs", "digest"] as const,
  list: (view: View) => ["jobs", "list", view] as const,
  job: (id: number) => ["jobs", "job", id] as const,
  profile: ["jobs", "profile"] as const,
  run: ["jobs", "run"] as const,
};

export function useDigest() {
  return useQuery({
    queryKey: jk.digest,
    queryFn: async () => unwrap(await api.GET("/jobs/digest")),
  });
}

export function useJobList(view: View, enabled = true) {
  return useQuery({
    queryKey: jk.list(view),
    enabled,
    queryFn: async () =>
      unwrap(await api.GET("/jobs", { params: { query: { view, limit: 100 } } })),
  });
}

export function useJob(id: number | null) {
  return useQuery({
    queryKey: jk.job(id ?? 0),
    enabled: id !== null,
    queryFn: async () =>
      unwrap(await api.GET("/jobs/{job_id}", { params: { path: { job_id: id! } } })),
  });
}

export function useSetJobState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: number; status: JobStatus | null }) => {
      const params = { path: { job_id: id } };
      unwrap(
        status
          ? await api.PUT("/jobs/{job_id}/state", { params, body: { status } })
          : await api.DELETE("/jobs/{job_id}/state", { params }),
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: all }),
  });
}

export function useJobProfile() {
  return useQuery({
    queryKey: jk.profile,
    queryFn: async () => unwrap(await api.GET("/jobs/profile")),
  });
}

export function useUpdateJobProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: JobProfilePatch) =>
      unwrap(await api.PATCH("/jobs/profile", { body: patch })),
    onSuccess: () => {
      toast.success("Profile saved, jobs rescored");
      return qc.invalidateQueries({ queryKey: all });
    },
  });
}

/** Latest fetch run; polls while one is running and refreshes job lists when it ends. */
export function useLatestRun() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: jk.run,
    queryFn: async () => {
      const prev = qc.getQueryData<{ status: string } | null>(jk.run);
      const run = unwrap(await api.GET("/jobs/runs/latest"));
      if (prev?.status === "running" && run && run.status !== "running") {
        void qc.invalidateQueries({ queryKey: ["jobs", "digest"] });
        void qc.invalidateQueries({ queryKey: ["jobs", "list"] });
      }
      return run;
    },
    refetchInterval: (q) => (q.state.data?.status === "running" ? 3000 : false),
  });
}

export function useRefreshJobs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/jobs/refresh")),
    onSuccess: (r) => {
      if (!r.queued) toast.info("A fetch is already running");
      // the worker picks it up within a second; start polling
      setTimeout(() => qc.invalidateQueries({ queryKey: jk.run }), 1000);
    },
  });
}
