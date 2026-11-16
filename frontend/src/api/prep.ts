import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap, type PrepCategory, type PrepMark } from "./client";

const pk = ["prep"] as const;

export function usePrepBank() {
  return useQuery({
    queryKey: pk,
    staleTime: Infinity,
    queryFn: async () => unwrap(await api.GET("/prep")),
  });
}

/** Optimistic: the mark flips instantly, the server catches up. */
export function useMarkQuestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { question_id: string; status: PrepMark | null }) =>
      unwrap(await api.PUT("/prep/progress", { body: v })),
    onMutate: (v) => {
      qc.setQueryData<PrepCategory[]>(pk, (old) =>
        old?.map((c) => ({
          ...c,
          questions: c.questions.map((q) =>
            q.id === v.question_id ? { ...q, status: v.status } : q,
          ),
        })),
      );
    },
    onError: () => qc.invalidateQueries({ queryKey: pk }),
  });
}
