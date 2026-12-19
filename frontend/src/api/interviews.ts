import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  api,
  unwrap,
  type Interview,
  type InterviewIn,
  type InterviewPatch,
  type InterviewRoundIn,
  type InterviewRoundPatch,
} from "./client";
import { tr } from "@/lib/i18n";

const ik = {
  list: ["interviews", "list"] as const,
  profile: ["interviews", "profile"] as const,
};

const running = (list: Interview[] | undefined) =>
  (list ?? []).some(
    (p) => p.brief_status === "running" || p.rounds.some((r) => r.prep_status === "running"),
  );

/** All processes with their rounds; polls while an AI job is running. */
export function useInterviews() {
  return useQuery({
    queryKey: ik.list,
    queryFn: async () => unwrap(await api.GET("/interviews")),
    refetchInterval: (q) => (running(q.state.data) ? 4000 : false),
  });
}

function useUpdateList() {
  const qc = useQueryClient();
  return (p: Interview) =>
    qc.setQueryData<Interview[]>(ik.list, (old) =>
      old?.some((x) => x.id === p.id)
        ? old.map((x) => (x.id === p.id ? p : x))
        : [p, ...(old ?? [])],
    );
}

export function useCreateInterview() {
  const put = useUpdateList();
  return useMutation({
    mutationFn: async ({ body, research }: { body: InterviewIn; research: boolean }) =>
      unwrap(await api.POST("/interviews", { body, params: { query: { research } } })),
    onSuccess: (p) => {
      put(p);
      toast.success(tr("{0} added", p.company));
    },
  });
}

export function useUpdateInterview() {
  const put = useUpdateList();
  return useMutation({
    mutationFn: async ({ id, body }: { id: number; body: InterviewPatch }) =>
      unwrap(await api.PATCH("/interviews/{pid}", { params: { path: { pid: id } }, body })),
    onSuccess: put,
  });
}

export function useDeleteInterview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/interviews/{pid}", { params: { path: { pid: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ik.list }),
  });
}

export function useGenerateBrief() {
  const put = useUpdateList();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.POST("/interviews/{pid}/brief", { params: { path: { pid: id } } })),
    onSuccess: put,
  });
}

export function useAddRound() {
  const put = useUpdateList();
  return useMutation({
    mutationFn: async ({
      pid,
      body,
      prep,
    }: {
      pid: number;
      body: InterviewRoundIn;
      prep: boolean;
    }) =>
      unwrap(
        await api.POST("/interviews/{pid}/rounds", {
          params: { path: { pid }, query: { prep } },
          body,
        }),
      ),
    onSuccess: put,
  });
}

export function useUpdateRound() {
  const put = useUpdateList();
  return useMutation({
    mutationFn: async ({ id, body }: { id: number; body: InterviewRoundPatch }) =>
      unwrap(await api.PATCH("/interviews/rounds/{rid}", { params: { path: { rid: id } }, body })),
    onSuccess: put,
  });
}

export function useDeleteRound() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/interviews/rounds/{rid}", { params: { path: { rid: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ik.list }),
  });
}

export function useGeneratePrep() {
  const put = useUpdateList();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.POST("/interviews/rounds/{rid}/prep", { params: { path: { rid: id } } })),
    onSuccess: put,
  });
}

export function useProfile() {
  return useQuery({
    queryKey: ik.profile,
    queryFn: async () => unwrap(await api.GET("/interviews/profile")),
  });
}

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (background: string) =>
      unwrap(await api.PUT("/interviews/profile", { body: { background } })),
    onSuccess: (d) => {
      qc.setQueryData(ik.profile, d);
      toast.success(tr("Background saved"));
    },
  });
}
