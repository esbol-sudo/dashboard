import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { tr } from "@/lib/i18n";

import { api, unwrap, type StudyGoalIn, type StudySessionIn } from "./client";

const KEY = ["study"] as const;

/** Exams, all the time logged for them and the running timer. */
export function useStudy() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => unwrap(await api.GET("/education/study")),
  });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

export function useSaveGoal() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: StudyGoalIn }) =>
      id
        ? unwrap(
            await api.PUT("/education/goals/{goal_id}", {
              params: { path: { goal_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/education/goals", { body: data })),
    onSuccess: refresh,
  });
}

export function useDeleteGoal() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/education/goals/{goal_id}", { params: { path: { goal_id: id } } })),
    onSuccess: refresh,
  });
}

export function useSaveSession() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      id,
      data,
      stopTimer = false,
    }: {
      id?: number;
      data: StudySessionIn;
      stopTimer?: boolean;
    }) =>
      id
        ? unwrap(
            await api.PUT("/education/sessions/{item_id}", {
              params: { path: { item_id: id } },
              body: data,
            }),
          )
        : unwrap(
            await api.POST("/education/sessions", {
              params: { query: { stop_timer: stopTimer } },
              body: data,
            }),
          ),
    onSuccess: (_, { id }) => {
      if (!id) toast.success(tr("Time saved"));
      return refresh();
    },
  });
}

export function useDeleteSession() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(
        await api.DELETE("/education/sessions/{item_id}", { params: { path: { item_id: id } } }),
      ),
    onSuccess: refresh,
  });
}

export function useStartStudyTimer() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (goal_id: number) =>
      unwrap(await api.PUT("/education/timer", { body: { goal_id } })),
    onSettled: refresh,
  });
}

export function useDiscardStudyTimer() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async () => unwrap(await api.DELETE("/education/timer")),
    onSettled: refresh,
  });
}
