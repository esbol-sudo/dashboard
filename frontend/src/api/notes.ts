import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap, type NoteIn } from "./client";

const nk = ["notes"] as const;

export function useNotes() {
  return useQuery({
    queryKey: nk,
    queryFn: async () => unwrap(await api.GET("/notes")),
  });
}

export function useSaveNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: NoteIn }) =>
      id
        ? unwrap(
            await api.PUT("/notes/{note_id}", { params: { path: { note_id: id } }, body: data }),
          )
        : unwrap(await api.POST("/notes", { body: data })),
    onSuccess: () => qc.invalidateQueries({ queryKey: nk }),
  });
}

export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/notes/{note_id}", { params: { path: { note_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: nk }),
  });
}
